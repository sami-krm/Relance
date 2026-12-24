import { and, asc, eq, lt } from "drizzle-orm";
import { alerteRecherche, rechercheEnregistree, user } from "../db/schema";
import { cleOffre } from "../shared/schemas";
import { sendEmail } from "./email";
import { chercherOffres } from "./recherche";
import { bd } from "./session";

// Doit rester identique au cron de wrangler.jsonc.
export const CRON_ALERTES = "5/10 6-18 * * *";
const VUES_MAX = 400;
const OFFRES_PAR_EMAIL = 10;

// Vérifie l'alerte la plus ancienne, une fois par jour au plus, et écrit seulement s'il y a du nouveau.
// shortcut: 78 passages par jour, donc 78 alertes actives au plus ; au-delà, chacune attend un ou plusieurs jours de plus.
export async function verifierAlerte(env: Env, aujourdhui: string) {
	const db = bd(env);
	const a = await db
		.select({
			id: alerteRecherche.rechercheId,
			vues: alerteRecherche.vues,
			nom: rechercheEnregistree.nom,
			motsCles: rechercheEnregistree.motsCles,
			ville: rechercheEnregistree.ville,
			distance: rechercheEnregistree.distance,
			debut: rechercheEnregistree.debut,
			email: user.email,
		})
		.from(alerteRecherche)
		.innerJoin(
			rechercheEnregistree,
			eq(rechercheEnregistree.id, alerteRecherche.rechercheId),
		)
		.innerJoin(user, eq(user.id, alerteRecherche.userId))
		.where(lt(alerteRecherche.verifieeLe, aujourdhui))
		.orderBy(asc(alerteRecherche.verifieeLe))
		.limit(1)
		.get();
	if (!a) return;
	const celleCi = eq(alerteRecherche.rechercheId, a.id);
	// D'abord en fin de file : une recherche en erreur ne bloque pas les autres.
	const prise = await db
		.update(alerteRecherche)
		.set({ verifieeLe: aujourdhui })
		.where(and(celleCi, lt(alerteRecherche.verifieeLe, aujourdhui)))
		.returning({ id: alerteRecherche.rechercheId });
	if (!prise.length) return;

	const { offres, panne } = await chercherOffres(env, a);
	// Résultat incomplet : le prendre pour référence ferait passer d'anciennes offres pour nouvelles.
	if (panne) return;
	const visibles = offres.filter(
		(o) => !a.debut || !o.dateDebut || o.dateDebut >= a.debut,
	);
	const dejaVues = new Set(a.vues);
	const nouvelles = visibles.filter((o) => !dejaVues.has(cleOffre(o)));
	if (a.vues && nouvelles.length) {
		const s = nouvelles.length > 1 ? "s" : "";
		const lignes = nouvelles
			.slice(0, OFFRES_PAR_EMAIL)
			.map((o) =>
				[
					`- ${o.intitule}`,
					[o.entreprise, o.lieu].filter(Boolean).join(", "),
					o.lien,
				]
					.filter(Boolean)
					.join("\n  "),
			);
		const reste = nouvelles.length - OFFRES_PAR_EMAIL;
		if (reste > 0)
			lignes.push(`Et ${reste} autre${reste > 1 ? "s" : ""} sur Relance.`);
		await sendEmail({
			to: a.email,
			subject: `Relance : ${nouvelles.length} nouvelle${s} offre${s} pour « ${a.nom} »`,
			text: `Bonjour,\n\nNouveau pour votre recherche « ${a.nom} » :\n\n${lignes.join("\n\n")}\n\nPour les ajouter à vos offres, ou arrêter cette alerte : ${env.BETTER_AUTH_URL}/recherche\n\nRelance`,
		});
	}
	await db
		.update(alerteRecherche)
		.set({
			vues: [...new Set([...visibles.map(cleOffre), ...(a.vues ?? [])])].slice(
				0,
				VUES_MAX,
			),
		})
		.where(celleCi);
}

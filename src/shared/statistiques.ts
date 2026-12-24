import { ajouterJours, type Statut, statuts } from "./schemas";

type C = { statut: Statut; dateEnvoi: string };
type R = { type: string; date: string; statut: string };

const enCours: Statut[] = ["envoyee", "reponse", "entretien", "offre"];
const avecReponse: Statut[] = ["reponse", "entretien", "offre", "refusee"];

// Depuis combien de jours l'entreprise se tait ; null si la candidature n'attend pas de réponse.
export function joursSansReponse(c: C, aujourdhui: string) {
	if (c.statut !== "envoyee" || !c.dateEnvoi || c.dateEnvoi > aujourdhui)
		return null;
	return (Date.parse(aujourdhui) - Date.parse(c.dateEnvoi)) / 86_400_000;
}

// Chiffres de la page « Aujourd'hui », calculés uniquement à partir des données du compte.
export function statistiques(
	candidatures: C[],
	rappels: R[],
	aujourdhui: string,
) {
	const jour = new Date(`${aujourdhui}T00:00:00Z`).getUTCDay();
	const lundi = ajouterJours(aujourdhui, -((jour + 6) % 7));
	const envoyees = candidatures.filter((c) => c.statut !== "brouillon");
	const reponses = candidatures.filter((c) => avecReponse.includes(c.statut));
	const aFaire = rappels.filter((r) => r.statut === "a_faire");
	return {
		enCours: candidatures.filter((c) => enCours.includes(c.statut)).length,
		// Un brouillon peut porter une date d'envoi prévue : il ne compte pas comme envoyé.
		envoyeesSemaine: envoyees.filter(
			(c) => c.dateEnvoi >= lundi && c.dateEnvoi <= aujourdhui,
		).length,
		envoyeesMois: envoyees.filter((c) =>
			c.dateEnvoi.startsWith(aujourdhui.slice(0, 7)),
		).length,
		entretiensAVenir: aFaire.filter(
			(r) => r.type === "entretien" && r.date >= aujourdhui,
		).length,
		rappelsDuJour: aFaire.filter((r) => r.date === aujourdhui).length,
		rappelsEnRetard: aFaire.filter((r) => r.date < aujourdhui).length,
		reponses: reponses.length,
		// null tant que rien n'est envoyé : pas de taux inventé.
		tauxReponse: envoyees.length
			? Math.round((100 * reponses.length) / envoyees.length)
			: null,
		parStatut: statuts.map((s) => ({
			statut: s,
			nombre: candidatures.filter((c) => c.statut === s).length,
		})),
	};
}

export type Etapes = { id: string; reponse: boolean; entretien: boolean };

// Réponses et entretiens obtenus par source ou par canal. L'historique compte : une candidature refusée
// après un entretien a bien obtenu un entretien.
export function parOrigine(
	candidatures: { id: string; statut: Statut; source: string; canal: string }[],
	etapes: Etapes[],
	cle: "source" | "canal",
) {
	const passees = new Map(etapes.map((e) => [e.id, e]));
	const groupes = Map.groupBy(
		candidatures.filter((c) => c.statut !== "brouillon"),
		(c) => c[cle] || "Non précisé",
	);
	return [...groupes]
		.map(([nom, liste]) => ({
			nom,
			envoyees: liste.length,
			reponses: liste.filter(
				(c) => avecReponse.includes(c.statut) || passees.get(c.id)?.reponse,
			).length,
			entretiens: liste.filter(
				(c) => c.statut === "entretien" || passees.get(c.id)?.entretien,
			).length,
		}))
		.sort((a, b) => b.envoyees - a.envoyees || a.nom.localeCompare(b.nom));
}

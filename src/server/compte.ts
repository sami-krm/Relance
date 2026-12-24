import { desc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { candidature, contact, document, entreprise, user } from "../db/schema";
import {
	importSchema,
	libellesStatut,
	normaliser,
	type ResultatImport,
	type Statut,
} from "../shared/schemas";
import { aujourdhuiParis } from "./rappels";
import { bd, type Contexte, exigerSession } from "./session";

// Cellule CSV : guillemets échappés, et une apostrophe devant =, +, -, @ pour qu'un tableur n'exécute pas de formule.
const cellule = (v: unknown) => {
	let texte = String(v ?? "");
	if (/^[=+\-@\t\r]/.test(texte)) texte = `'${texte}`;
	return `"${texte.replaceAll('"', '""')}"`;
};

export const routesCompte = new Hono<Contexte>()
	.use(exigerSession)
	.get("/export.csv", async (c) => {
		const lignes = await bd(c.env)
			.select({
				poste: candidature.poste,
				entreprise: entreprise.nom,
				statut: candidature.statut,
				dateEnvoi: candidature.dateEnvoi,
				canal: candidature.canal,
				contact: contact.nom,
				source: candidature.source,
				lien: candidature.lien,
				cv: document.nom,
				etiquettes: candidature.etiquettes,
				notes: candidature.notes,
				creeeLe: candidature.createdAt,
			})
			.from(candidature)
			.innerJoin(entreprise, eq(entreprise.id, candidature.entrepriseId))
			.leftJoin(contact, eq(contact.id, candidature.contactId))
			.leftJoin(document, eq(document.id, candidature.cvId))
			.where(eq(candidature.userId, c.var.userId))
			.orderBy(desc(candidature.createdAt));
		const entetes = [
			"Poste",
			"Entreprise",
			"Statut",
			"Date d'envoi",
			"Canal",
			"Contact",
			"Source",
			"Lien de l'offre",
			"CV",
			"Étiquettes",
			"Notes",
			"Créée le",
		];
		const csv = [
			entetes,
			...lignes.map((l) => [
				l.poste,
				l.entreprise,
				libellesStatut[l.statut as Statut] ?? l.statut,
				l.dateEnvoi,
				l.canal,
				l.contact,
				l.source,
				l.lien,
				l.cv,
				l.etiquettes.join(", "),
				l.notes,
				l.creeeLe.toISOString().slice(0, 10),
			]),
		]
			.map((ligne) => ligne.map(cellule).join(";"))
			.join("\r\n");
		// BOM et « ; » : Excel en français ouvre le fichier directement avec les accents.
		return c.body(`﻿${csv}\r\n`, 200, {
			"content-type": "text/csv; charset=utf-8",
			"content-disposition": 'attachment; filename="candidatures-relance.csv"',
			"cache-control": "private, no-store",
		});
	})
	// Import par lots de 100. Une candidature déjà présente (même poste, entreprise et date) est ignorée :
	// on peut relancer un import interrompu. Aucune relance automatique : elles seraient toutes en retard.
	.post("/import", async (c) => {
		const r = importSchema.safeParse(await c.req.json().catch(() => null));
		if (!r.success) return c.json({ message: "Import invalide." }, 400);
		const db = bd(c.env);
		const userId = c.var.userId;
		const [entreprises, existantes] = await Promise.all([
			db
				.select({ id: entreprise.id, nom: entreprise.nom })
				.from(entreprise)
				.where(eq(entreprise.userId, userId)),
			db
				.select({
					poste: candidature.poste,
					entrepriseId: candidature.entrepriseId,
					dateEnvoi: candidature.dateEnvoi,
				})
				.from(candidature)
				.where(eq(candidature.userId, userId)),
		]);
		const ids = new Map(entreprises.map((e) => [normaliser(e.nom), e.id]));
		const cle = (x: {
			poste: string;
			entrepriseId: string;
			dateEnvoi: string;
		}) => `${x.entrepriseId}|${normaliser(x.poste)}|${x.dateEnvoi}`;
		const presentes = new Set(existantes.map(cle));
		const auj = aujourdhuiParis(new Date());
		const nouvellesEntreprises: { id: string; nom: string }[] = [];
		const ajouts = [];
		for (const l of r.data.lignes) {
			const nom = normaliser(l.entreprise) || l.entreprise;
			const connue = ids.get(nom);
			const entrepriseId = connue ?? crypto.randomUUID();
			const c1 = cle({ ...l, entrepriseId });
			if (presentes.has(c1)) continue;
			presentes.add(c1);
			if (!connue) {
				ids.set(nom, entrepriseId);
				nouvellesEntreprises.push({ id: entrepriseId, nom: l.entreprise });
			}
			ajouts.push({
				...l,
				id: crypto.randomUUID(),
				entrepriseId,
				evenementId: crypto.randomUUID(),
				evenementDate: (l.statut === "envoyee" && l.dateEnvoi) || auj,
			});
		}
		// Une requête par table, lignes en un seul paramètre JSON : D1 limite les paramètres et les requêtes.
		const lignes = JSON.stringify(ajouts);
		if (ajouts.length)
			await c.env.DB.batch([
				c.env.DB.prepare(
					`insert into company (id, user_id, nom)
					select value ->> 'id', ?1, value ->> 'nom' from json_each(?2)`,
				).bind(userId, JSON.stringify(nouvellesEntreprises)),
				c.env.DB.prepare(
					`insert into application
					(id, user_id, company_id, poste, statut, date_envoi, canal, source, lien, etiquettes, notes)
					select value ->> 'id', ?1, value ->> 'entrepriseId', value ->> 'poste', value ->> 'statut',
						value ->> 'dateEnvoi', value ->> 'canal', value ->> 'source', value ->> 'lien',
						value -> 'etiquettes', value ->> 'notes'
					from json_each(?2)`,
				).bind(userId, lignes),
				c.env.DB.prepare(
					`insert into application_event (id, application_id, type, statut, date)
					select value ->> 'evenementId', value ->> 'id', 'statut', value ->> 'statut', value ->> 'evenementDate'
					from json_each(?1)`,
				).bind(lignes),
			]);
		return c.json<ResultatImport>({
			importees: ajouts.length,
			dejaPresentes: r.data.lignes.length - ajouts.length,
		});
	})
	.delete("/", async (c) => {
		const r = z
			.object({ confirmation: z.literal("SUPPRIMER") })
			.safeParse(await c.req.json().catch(() => null));
		if (!r.success)
			return c.json({ message: "Tapez SUPPRIMER pour confirmer." }, 400);
		// Fichiers d'abord : si R2 échoue, la base reste intacte et l'on peut réessayer.
		let curseur: string | undefined;
		do {
			const page = await c.env.DOCUMENTS.list({
				prefix: `${c.var.userId}/`,
				cursor: curseur,
			});
			if (page.objects.length)
				await c.env.DOCUMENTS.delete(page.objects.map((o) => o.key));
			curseur = page.truncated ? page.cursor : undefined;
		} while (curseur);
		// Toutes les tables du compte sont en cascade sur user (sessions comprises).
		await bd(c.env).delete(user).where(eq(user.id, c.var.userId));
		return c.body(null, 204);
	});

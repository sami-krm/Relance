import { and, count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import type { z } from "zod";
import {
	alerteRecherche,
	entreprise,
	offre,
	rechercheEnregistree,
} from "../db/schema";
import {
	ALERTES_MAX,
	cleOffre,
	type EntrepriseTrouvee,
	lienSchema,
	memeOffre,
	normaliser,
	type OffreTrouvee,
	offreTrouveeSchema,
	type ResultatEntreprises,
	type ResultatRecherche,
	rechercheSchema,
	SOURCE_LIEN,
} from "../shared/schemas";
import { lireOffre } from "./lien";
import { bd, type Contexte, exigerSession } from "./session";

const FT_JETON =
	"https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire";
const ROMEO =
	"https://api.francetravail.io/partenaire/romeo/v2/predictionMetiers";
const LBA_OFFRES = "https://api.apprentissage.beta.gouv.fr/api/job/v1/search";
const GEO = "https://geo.api.gouv.fr/communes";
const LBB = "https://api.francetravail.io/partenaire/labonneboite/v2/recherche";

type EntrepriseLbb = {
	id?: number | string;
	siret?: string;
	company_name?: string;
	office_name?: string;
	city?: string;
	naf_label?: string;
	headcount_min?: string | number;
	headcount_max?: string | number;
	is_high_potential?: boolean;
};

// La Bonne Boîte (France Travail) : entreprises qui devraient recruter dans les 6 mois, pour les candidatures spontanées.
async function bonneBoite(
	env: Env,
	romes: string[],
	commune: Commune | undefined,
	distance: number,
): Promise<EntrepriseTrouvee[]> {
	const params = new URLSearchParams({ page_size: "20" });
	for (const r of romes) params.append("rome", r);
	if (commune) {
		params.set("latitude", String(commune.latitude));
		params.set("longitude", String(commune.longitude));
		params.set("distance", String(distance));
	}
	const res = await fetch(`${LBB}?${params}`, {
		headers: {
			authorization: `Bearer ${await jetonFranceTravail(env, "api_labonneboitev2 search office")}`,
			accept: "application/json",
		},
	});
	// Le corps d'erreur de l'API explique un refus (scope, paramètre) sans contenir de secret.
	if (!res.ok)
		throw new Error(
			`labonneboite ${res.status} ${(await res.text()).slice(0, 300)}`,
		);
	const { items = [] } = await res.json<{ items?: EntrepriseLbb[] }>();
	return items.map((e) => ({
		id: String(e.siret ?? e.id ?? ""),
		nom: e.company_name || e.office_name || "Entreprise",
		ville: e.city ?? "",
		secteur: e.naf_label ?? "",
		effectif:
			// « 0 à 0 » signifie que l'effectif n'est pas connu.
			e.headcount_min != null && Number(e.headcount_max) > 0
				? `${e.headcount_min} à ${e.headcount_max} salariés`
				: "",
		fortPotentiel: !!e.is_high_potential,
	}));
}

type Commune = { latitude: number; longitude: number };

// Jetons France Travail gardés en mémoire de l'isolat, un par scope : si une API n'est pas activée, les autres marchent.
const jetonsFT = new Map<string, { valeur: string; expire: number }>();

async function jetonFranceTravail(env: Env, scope = "api_romeov2") {
	const enCache = jetonsFT.get(scope);
	if (enCache && enCache.expire > Date.now()) return enCache.valeur;
	const res = await fetch(FT_JETON, {
		method: "POST",
		headers: { "content-type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			grant_type: "client_credentials",
			client_id: env.FRANCE_TRAVAIL_CLIENT_ID,
			client_secret: env.FRANCE_TRAVAIL_CLIENT_SECRET,
			scope,
		}),
	});
	// La réponse d'erreur OAuth (error, error_description) ne contient pas de secret.
	if (!res.ok)
		throw new Error(`jeton ${res.status} ${(await res.text()).slice(0, 200)}`);
	const {
		access_token,
		expires_in,
		scope: accorde,
	} = await res.json<{
		access_token: string;
		expires_in: number;
		scope?: string;
	}>();
	// Le serveur peut ignorer un scope non accordé sans erreur : on le signale.
	const accordes = accorde?.split(" ") ?? [];
	if (accorde && scope.split(" ").some((x) => !accordes.includes(x)))
		console.error(
			"jeton France Travail sans le scope",
			scope,
			"accordé :",
			accorde,
		);
	jetonsFT.set(scope, {
		valeur: access_token,
		expire: Date.now() + (expires_in - 60) * 1000,
	});
	return access_token;
}

// ROMEO (France Travail) traduit les mots-clés en métiers du ROME : La bonne alternance ne cherche pas par mots-clés.
async function metiersRome(env: Env, motsCles: string) {
	const res = await fetch(ROMEO, {
		method: "POST",
		headers: {
			authorization: `Bearer ${await jetonFranceTravail(env)}`,
			"content-type": "application/json",
			accept: "application/json",
		},
		body: JSON.stringify({
			appellations: [{ intitule: motsCles, identifiant: "1" }],
			options: { nomAppelant: "relance", nbResultats: 3 },
		}),
	});
	if (!res.ok) throw new Error(`romeo ${res.status}`);
	const [prediction] =
		await res.json<
			{ metiersRome?: { codeRome: string; libelleRome: string }[] }[]
		>();
	// Plusieurs appellations peuvent appartenir au même métier.
	return [
		...new Map(
			(prediction?.metiersRome ?? []).map((m) => [m.codeRome, m.libelleRome]),
		),
	];
}

type OffreLBA = {
	identifier: { id: string | null; partner_job_id: string };
	workplace: {
		name: string | null;
		legal_name: string | null;
		location: { address: string };
	};
	apply: { url: string };
	contract: { start: string | null };
	offer: {
		title: string;
		description: string;
		publication: { creation: string | null };
	};
};

async function bonneAlternance(
	env: Env,
	romes: string[],
	commune: Commune | undefined,
	distance: number,
) {
	const params = new URLSearchParams();
	if (romes.length) params.set("romes", romes.join(","));
	if (commune) {
		params.set("latitude", String(commune.latitude));
		params.set("longitude", String(commune.longitude));
		params.set("radius", String(distance));
	}
	const res = await fetch(`${LBA_OFFRES}?${params}`, {
		headers: { authorization: `Bearer ${env.LBA_API_TOKEN}` },
	});
	if (!res.ok) throw new Error(`offres ${res.status}`);
	const texte = await res.text();
	const { jobs = [] } = lireSansRecruteurs(texte);
	return jobs;
}

// La réponse joint toujours 150 entreprises (environ 100 Ko) que Relance n'affiche pas : on coupe le texte
// avant elles pour ne pas les décoder (limite de 10 ms de calcul). Dans une chaîne JSON, un guillemet est
// toujours échappé, donc `"recruiters":[` ne peut être que la clé elle-même.
// shortcut: suppose que "recruiters" suit "jobs" ; sinon on décode tout, plus lentement mais correctement.
export function lireSansRecruteurs(texte: string): { jobs?: OffreLBA[] } {
	const i = texte.indexOf(',"recruiters":[');
	if (i > 0 && texte.lastIndexOf('"jobs":', i) > 0)
		try {
			return JSON.parse(`${texte.slice(0, i)}}`);
		} catch {}
	return JSON.parse(texte);
}

const depuisLBA = (o: OffreLBA): OffreTrouvee => ({
	source: "La bonne alternance",
	idSource: o.identifier.id ?? o.identifier.partner_job_id,
	intitule: o.offer.title,
	// Certains employeurs restent anonymes ; un nom vide empêcherait d'ajouter l'offre.
	entreprise:
		o.workplace.name || o.workplace.legal_name || "Entreprise non communiquée",
	lieu: o.workplace.location.address,
	lien: o.apply.url,
	datePublication: o.offer.publication.creation?.slice(0, 10) ?? "",
	dateDebut: o.contract.start?.slice(0, 10) ?? "",
	description: o.offer.description,
});

async function trouverCommune(ville: string): Promise<Commune | undefined> {
	const params = new URLSearchParams({
		nom: ville,
		fields: "centre",
		boost: "population",
		limit: "1",
	});
	const res = await fetch(`${GEO}?${params}`);
	if (!res.ok) throw new Error(`commune ${res.status}`);
	const [c] = await res.json<{ centre: { coordinates: [number, number] } }[]>();
	return (
		c && {
			longitude: c.centre.coordinates[0],
			latitude: c.centre.coordinates[1],
		}
	);
}

const motsDe = (s: string) =>
	s
		.toLowerCase()
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.split(/[^a-z0-9]+/)
		.filter(Boolean);

// Partagé entre la page de recherche et les alertes. « panne » : un service n'a pas répondu, le résultat est incomplet.
export async function chercherOffres(
	env: Env,
	{ motsCles, ville, distance }: z.infer<typeof rechercheSchema>,
): Promise<ResultatRecherche & { panne: boolean }> {
	let panne = false;
	const avertissements: string[] = [];
	let commune: Commune | undefined;
	// Le lieu vient souvent du profil, en texte libre (« Peu importe la ville ») : on cherche alors partout.
	if (ville) {
		commune = await trouverCommune(ville).catch(() => {
			panne = true;
			return undefined;
		});
		if (!commune)
			avertissements.push(
				`Ville « ${ville} » non reconnue : la recherche porte sur toute la France.`,
			);
	}

	let metiers: [string, string][] = [];
	if (motsCles)
		try {
			metiers = await metiersRome(env, motsCles);
		} catch (e) {
			console.error("recherche ROMEO", e);
			panne = true;
			avertissements.push(
				"Les métiers n'ont pas pu être reconnus : seuls les intitulés contenant vos mots-clés sont affichés.",
			);
		}
	const avertissement = avertissements.join(" ") || undefined;
	const sources: ResultatRecherche["sources"] = [];
	let offres: OffreTrouvee[] = [];
	// Sans métier ni lieu, La bonne alternance renverrait toute la France sans rapport avec la recherche.
	if (!metiers.length && !commune)
		sources.push({
			nom: "La bonne alternance",
			ok: false,
			message:
				"Aucun métier reconnu : précisez les mots-clés ou indiquez une ville.",
		});
	else
		try {
			const trouvees = (
				await bonneAlternance(
					env,
					metiers.map(([code]) => code),
					commune,
					distance,
				)
			).map(depuisLBA);
			const mots = motsDe(motsCles);
			offres =
				metiers.length || !mots.length
					? trouvees
					: trouvees.filter((o) =>
							motsDe(o.intitule).some((m) => mots.includes(m)),
						);
			sources.push({ nom: "La bonne alternance", ok: true });
		} catch (e) {
			console.error("recherche La bonne alternance", e);
			panne = true;
			sources.push({
				nom: "La bonne alternance",
				ok: false,
				message: "Source indisponible pour le moment.",
			});
		}
	// Une même annonce peut être republiée : on n'en garde qu'une.
	const vues = new Set<string>();
	offres = offres.filter((o) => {
		const cle = cleOffre(o);
		return !vues.has(cle) && vues.add(cle);
	});
	return {
		offres,
		metiers: metiers.map(([, libelle]) => libelle),
		sources,
		avertissement,
		panne,
	};
}

// Un compte ne peut pas épuiser seul la clé La bonne alternance, partagée par tous, ni faire lire des pages en boucle.
const limiter = createMiddleware<Contexte>(async (c, next) => {
	const { success } = await c.env.LIMITE_RECHERCHE.limit({
		key: c.var.userId,
	});
	if (!success)
		return c.json(
			{ message: "Trop de recherches. Réessayez dans une minute." },
			429,
		);
	await next();
});

export const routesRecherche = new Hono<Contexte>()
	.use(exigerSession)
	.get("/", limiter, async (c) => {
		const r = rechercheSchema.safeParse(c.req.query());
		if (!r.success) return c.json({ message: "Recherche invalide." }, 400);
		if (!r.data.motsCles && !r.data.ville)
			return c.json({ message: "Indiquez des mots-clés ou une ville." }, 400);

		const { panne: _panne, ...resultat } = await chercherOffres(c.env, r.data);
		return c.json<ResultatRecherche>(resultat);
	})
	// Entreprises qui recrutent (La Bonne Boîte), pour les candidatures spontanées.
	.get("/entreprises", limiter, async (c) => {
		const r = rechercheSchema.safeParse(c.req.query());
		if (!r.success) return c.json({ message: "Recherche invalide." }, 400);
		const { motsCles, ville, distance } = r.data;
		if (!motsCles)
			return c.json({ message: "Indiquez un métier ou des mots-clés." }, 400);
		const commune = ville
			? await trouverCommune(ville).catch(() => undefined)
			: undefined;
		let metiers: [string, string][] = [];
		try {
			metiers = await metiersRome(c.env, motsCles);
		} catch (e) {
			console.error("entreprises ROMEO", e);
			return c.json<ResultatEntreprises>({
				entreprises: [],
				metiers: [],
				message:
					"Les métiers n'ont pas pu être reconnus pour le moment : réessayez plus tard.",
			});
		}
		if (!metiers.length)
			return c.json<ResultatEntreprises>({
				entreprises: [],
				metiers: [],
				message: "Aucun métier reconnu : précisez les mots-clés.",
			});
		try {
			return c.json<ResultatEntreprises>({
				entreprises: await bonneBoite(
					c.env,
					metiers.map(([code]) => code),
					commune,
					distance,
				),
				metiers: metiers.map(([, libelle]) => libelle),
				message:
					ville && !commune
						? `Ville « ${ville} » non reconnue : la recherche porte sur toute la France.`
						: undefined,
			});
		} catch (e) {
			console.error("entreprises La Bonne Boîte", e);
			return c.json<ResultatEntreprises>({
				entreprises: [],
				metiers: metiers.map(([, libelle]) => libelle),
				message: "La Bonne Boîte est indisponible pour le moment.",
			});
		}
	})
	// Ajout en un clic à « Mes offres » : l'entreprise est retrouvée par son nom, ou créée.
	.post("/offres", async (c) => {
		const r = offreTrouveeSchema.safeParse(
			await c.req.json().catch(() => null),
		);
		if (!r.success) return c.json({ message: "Offre invalide." }, 400);
		const o = r.data;
		const db = bd(c.env);
		const userId = c.var.userId;
		const deja = (
			await db
				.select({
					id: offre.id,
					source: offre.source,
					idSource: offre.sourceId,
					intitule: offre.intitule,
					lieu: offre.lieu,
					entreprise: entreprise.nom,
				})
				.from(offre)
				.innerJoin(entreprise, eq(offre.entrepriseId, entreprise.id))
				.where(eq(offre.userId, userId))
		).find((e) => memeOffre(e, o));
		if (deja)
			return c.json(
				{ message: "Cette offre est déjà dans vos offres.", id: deja.id },
				409,
			);

		const existante = (
			await db
				.select({ id: entreprise.id, nom: entreprise.nom })
				.from(entreprise)
				.where(eq(entreprise.userId, userId))
		).find((e) => normaliser(e.nom) === normaliser(o.entreprise));
		const entrepriseId = existante?.id ?? crypto.randomUUID();
		const id = crypto.randomUUID();
		const ajout = db.insert(offre).values({
			id,
			userId,
			entrepriseId,
			intitule: o.intitule,
			lieu: o.lieu,
			// Les sources de la recherche ne donnent que de l'alternance ; un lien quelconque, on ne sait pas.
			contrat: o.source === SOURCE_LIEN ? "" : "Alternance",
			source: o.source,
			sourceId: o.idSource,
			lien: o.lien,
			datePublication: o.datePublication,
			dateLimite: o.dateLimite,
			description: o.description,
		});
		try {
			if (existante) await ajout;
			else
				await db.batch([
					db
						.insert(entreprise)
						.values({ id: entrepriseId, userId, nom: o.entreprise }),
					ajout,
				]);
		} catch (e) {
			// Double clic : l'index unique a refusé la seconde insertion.
			if (`${e} ${(e as Error).cause}`.includes("UNIQUE"))
				return c.json(
					{ message: "Cette offre est déjà dans vos offres." },
					409,
				);
			throw e;
		}
		return c.json({ id }, 201);
	})
	// Alertes par e-mail : les identifiants des recherches enregistrées surveillées.
	.get("/alertes", async (c) =>
		c.json(
			(
				await bd(c.env)
					.select({ id: alerteRecherche.rechercheId })
					.from(alerteRecherche)
					.where(eq(alerteRecherche.userId, c.var.userId))
			).map((a) => a.id),
		),
	)
	.put("/alertes/:id", async (c) => {
		const db = bd(c.env);
		const id = c.req.param("id");
		const userId = c.var.userId;
		const recherche = await db
			.select({ id: rechercheEnregistree.id })
			.from(rechercheEnregistree)
			.where(
				and(
					eq(rechercheEnregistree.id, id),
					eq(rechercheEnregistree.userId, userId),
				),
			)
			.get();
		if (!recherche) return c.json({ message: "Recherche introuvable." }, 404);
		const actives = await db
			.select({ n: count() })
			.from(alerteRecherche)
			.where(eq(alerteRecherche.userId, userId))
			.get();
		if ((actives?.n ?? 0) >= ALERTES_MAX)
			return c.json(
				{ message: `${ALERTES_MAX} alertes au plus : arrêtez-en une d'abord.` },
				409,
			);
		await db
			.insert(alerteRecherche)
			.values({ rechercheId: id, userId })
			.onConflictDoNothing();
		return c.body(null, 204);
	})
	.delete("/alertes/:id", async (c) => {
		await bd(c.env)
			.delete(alerteRecherche)
			.where(
				and(
					eq(alerteRecherche.rechercheId, c.req.param("id")),
					eq(alerteRecherche.userId, c.var.userId),
				),
			);
		return c.body(null, 204);
	})
	// Lit une page d'offre pour préremplir le formulaire ; rien n'est enregistré ici.
	.post("/lien", limiter, async (c) => {
		const r = lienSchema.safeParse(await c.req.json().catch(() => null));
		if (!r.success) return c.json({ message: "Lien invalide." }, 400);
		const offre = await lireOffre(r.data.url).catch((e) => {
			console.error("lecture du lien", e);
			return null;
		});
		return c.json({
			offre,
			message: offre?.intitule
				? undefined
				: "Cette page ne fournit pas d'informations lisibles : complétez les champs à la main.",
		});
	});

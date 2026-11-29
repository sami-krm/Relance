import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { entreprise, offre } from "../db/schema";
import {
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
const ADZUNA = "https://api.adzuna.com/v1/api/jobs/fr/search/1";
const LBB = "https://api.francetravail.io/partenaire/labonneboite/v2/recherche";

// Clés Adzuna facultatives : sans elles, la source est indiquée comme non configurée.
type ClesAdzuna = { ADZUNA_APP_ID?: string; ADZUNA_APP_KEY?: string };
const sansBalises = (t = "") => t.replace(/<[^>]+>/g, "").trim();

type OffreAdzuna = {
	id: string | number;
	title?: string;
	description?: string;
	created?: string;
	redirect_url: string;
	company?: { display_name?: string };
	location?: { display_name?: string };
};

// Adzuna : agrégateur d'offres d'emploi (API officielle), limité aux annonces qui parlent d'alternance.
async function adzuna(
	env: Env,
	motsCles: string,
	ville: string,
	commune: Commune | undefined,
	distance: number,
): Promise<OffreTrouvee[] | null> {
	const { ADZUNA_APP_ID, ADZUNA_APP_KEY } = env as Env & ClesAdzuna;
	if (!ADZUNA_APP_ID || !ADZUNA_APP_KEY) return null;
	const params = new URLSearchParams({
		app_id: ADZUNA_APP_ID,
		app_key: ADZUNA_APP_KEY,
		results_per_page: "20",
		what: `${motsCles} alternance`.trim(),
		"content-type": "application/json",
	});
	if (commune) {
		params.set("where", ville);
		params.set("distance", String(distance));
	}
	const res = await fetch(`${ADZUNA}?${params}`);
	if (!res.ok) throw new Error(`adzuna ${res.status}`);
	const { results = [] } = await res.json<{ results?: OffreAdzuna[] }>();
	return results.map((o) => ({
		source: "Adzuna",
		idSource: String(o.id),
		intitule: sansBalises(o.title).slice(0, 200),
		entreprise:
			sansBalises(o.company?.display_name) || "Entreprise non communiquée",
		lieu: o.location?.display_name ?? "",
		lien: o.redirect_url,
		datePublication: o.created?.slice(0, 10) ?? "",
		dateDebut: "",
		description: sansBalises(o.description),
	}));
}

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
			authorization: `Bearer ${await jetonFranceTravail(env, "api_labonneboitev2")}`,
			accept: "application/json",
		},
	});
	if (!res.ok) throw new Error(`labonneboite ${res.status}`);
	const corps = await res.json<Record<string, unknown>>();
	// shortcut: la documentation ne nomme pas la liste de résultats ; on prend la première trouvée.
	const liste = (corps.items ??
		corps.results ??
		corps.companies ??
		[]) as EntrepriseLbb[];
	return liste.map((e) => ({
		id: String(e.siret ?? e.id ?? ""),
		nom: e.company_name || e.office_name || "Entreprise",
		ville: e.city ?? "",
		secteur: e.naf_label ?? "",
		effectif:
			e.headcount_min != null && e.headcount_max != null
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
	const { access_token, expires_in } = await res.json<{
		access_token: string;
		expires_in: number;
	}>();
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
		const { motsCles, ville, distance } = r.data;
		if (!motsCles && !ville)
			return c.json({ message: "Indiquez des mots-clés ou une ville." }, 400);

		const avertissements: string[] = [];
		let commune: Commune | undefined;
		// Le lieu vient souvent du profil, en texte libre (« Peu importe la ville ») : on cherche alors partout.
		if (ville) {
			commune = await trouverCommune(ville).catch(() => undefined);
			if (!commune)
				avertissements.push(
					`Ville « ${ville} » non reconnue : la recherche porte sur toute la France.`,
				);
		}

		let metiers: [string, string][] = [];
		if (motsCles)
			try {
				metiers = await metiersRome(c.env, motsCles);
			} catch (e) {
				console.error("recherche ROMEO", e);
				avertissements.push(
					"Les métiers n'ont pas pu être reconnus : seuls les intitulés contenant vos mots-clés sont affichés.",
				);
			}
		const avertissement = avertissements.join(" ") || undefined;
		// Les sources sont interrogées en même temps ; une source en panne n'empêche pas les autres.
		const [lba, adz] = await Promise.allSettled([
			// Sans métier ni lieu, La bonne alternance renverrait toute la France sans rapport avec la recherche.
			metiers.length || commune
				? bonneAlternance(
						c.env,
						metiers.map(([code]) => code),
						commune,
						distance,
					).then((l) => l.map(depuisLBA))
				: Promise.resolve(null),
			adzuna(c.env, motsCles, ville, commune, distance),
		]);
		const sources: ResultatRecherche["sources"] = [];
		let offres: OffreTrouvee[] = [];
		if (lba.status === "rejected") {
			console.error("recherche La bonne alternance", lba.reason);
			sources.push({
				nom: "La bonne alternance",
				ok: false,
				message: "Source indisponible pour le moment.",
			});
		} else if (lba.value === null)
			sources.push({
				nom: "La bonne alternance",
				ok: false,
				message:
					"Aucun métier reconnu : précisez les mots-clés ou indiquez une ville.",
			});
		else {
			const mots = motsDe(motsCles);
			offres =
				metiers.length || !mots.length
					? lba.value
					: lba.value.filter((o) =>
							motsDe(o.intitule).some((m) => mots.includes(m)),
						);
			sources.push({ nom: "La bonne alternance", ok: true });
		}
		if (adz.status === "rejected") {
			console.error("recherche Adzuna", adz.reason);
			sources.push({
				nom: "Adzuna",
				ok: false,
				message: "Source indisponible pour le moment.",
			});
		} else if (adz.value === null)
			sources.push({
				nom: "Adzuna",
				ok: false,
				message: "Source pas encore configurée.",
			});
		else {
			offres.push(...adz.value);
			sources.push({ nom: "Adzuna", ok: true });
		}
		// Une même annonce peut arriver deux fois (deux sources, ou republiée) : on n'en garde qu'une.
		const vues = new Set<string>();
		offres = offres.filter((o) => {
			const cle = [o.entreprise, o.intitule, o.lieu].map(normaliser).join("|");
			return !vues.has(cle) && vues.add(cle);
		});
		return c.json<ResultatRecherche>({
			offres,
			metiers: metiers.map(([, libelle]) => libelle),
			sources,
			avertissement,
		});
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

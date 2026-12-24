import { and, asc, eq, lte, or, sql } from "drizzle-orm";
import { type Context, Hono } from "hono";
import {
	candidature,
	entreprise,
	preference,
	rappel,
	user,
} from "../db/schema";
import {
	ajouterJours,
	modificationRappelSchema,
	type Rappel,
	type Reglages,
	rappelSchema,
	reglagesParDefaut,
	reglagesSchema,
	typesRappel,
} from "../shared/schemas";
import { sendEmail } from "./email";
import { bd, type Contexte, exigerSession } from "./session";

type C = Context<Contexte>;

export const aujourdhuiParis = (maintenant = new Date()) =>
	new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(
		maintenant,
	);

export async function lireReglages(
	env: Env,
	userId: string,
): Promise<Reglages> {
	const r = await bd(env)
		.select({
			delaiRelance: preference.delaiRelance,
			delaiSansReponse: preference.delaiSansReponse,
			emailsRappel: preference.emailsRappel,
		})
		.from(preference)
		.where(eq(preference.userId, userId))
		.get();
	return r ?? reglagesParDefaut;
}

// Au passage à « Envoyée », Relance propose une relance à date d'envoi + délai (modifiable ou supprimable ensuite).
export async function relanceAuto(
	env: Env,
	userId: string,
	candidatureId: string,
	poste: string,
	dateEnvoi: string,
) {
	const db = bd(env);
	const dejaPrevue = await db
		.select({ id: rappel.id })
		.from(rappel)
		.where(
			and(
				eq(rappel.candidatureId, candidatureId),
				eq(rappel.type, "relance"),
				eq(rappel.statut, "a_faire"),
			),
		)
		.get();
	if (dejaPrevue) return [];
	const { delaiRelance } = await lireReglages(env, userId);
	// Renvoyée dans un tableau : une requête Drizzle s'exécuterait dès l'await (elle est « thenable »).
	return [
		db.insert(rappel).values({
			id: crypto.randomUUID(),
			userId,
			candidatureId,
			type: "relance",
			titre: `Relancer « ${poste} »`,
			date: ajouterJours(dateEnvoi, delaiRelance),
		}),
	];
}

const duCompte = (c: C) =>
	and(eq(rappel.id, c.req.param("id") ?? ""), eq(rappel.userId, c.var.userId));

// Export iCalendar (RFC 5545) : un événement sur la journée par rappel à faire.
const echapper = (t: string) =>
	t
		.replace(/\\/g, "\\\\")
		.replace(/([,;])/g, "\\$1")
		.replace(/\r?\n/g, "\\n");
const dateIcs = (iso: string) => iso.replaceAll("-", "");
// Les lignes de plus de 75 octets se replient : retour à la ligne suivi d'une espace.
function plier(ligne: string) {
	const octets = new TextEncoder();
	const morceaux: string[] = [];
	let courant = "";
	for (const car of ligne) {
		if (octets.encode(courant + car).length > (morceaux.length ? 74 : 75)) {
			morceaux.push(courant);
			courant = "";
		}
		courant += car;
	}
	morceaux.push(courant);
	return morceaux.join("\r\n ");
}

// Heure de Paris vers l'instant UTC, sans fuseau à décrire dans le fichier.
function instantParis(date: string, heure: string) {
	const naif = new Date(`${date}T${heure}:00Z`);
	const paris = new Intl.DateTimeFormat("sv-SE", {
		timeZone: "Europe/Paris",
		dateStyle: "short",
		timeStyle: "medium",
	}).format(naif);
	const decalage = Date.parse(`${paris.replace(" ", "T")}Z`) - naif.getTime();
	return new Date(naif.getTime() - decalage);
}
const horodatageIcs = (d: Date) =>
	`${d.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;

// Sans heure, l'événement occupe la journée ; avec une heure, il dure une heure.
function bornesIcs(date: string, heure: string) {
	if (!heure)
		return [
			`DTSTART;VALUE=DATE:${dateIcs(date)}`,
			`DTEND;VALUE=DATE:${dateIcs(ajouterJours(date, 1))}`,
		];
	const debut = instantParis(date, heure);
	return [
		`DTSTART:${horodatageIcs(debut)}`,
		`DTEND:${horodatageIcs(new Date(debut.getTime() + 3_600_000))}`,
	];
}

export function calendrierIcs(
	rappels: Pick<Rappel, "id" | "type" | "titre" | "date" | "heure" | "lieu">[],
	maintenant = new Date(),
) {
	const horodatage = horodatageIcs(maintenant);
	return [
		"BEGIN:VCALENDAR",
		"VERSION:2.0",
		"PRODID:-//Relance//Rappels//FR",
		"CALSCALE:GREGORIAN",
		"X-WR-CALNAME:Relance",
		"REFRESH-INTERVAL;VALUE=DURATION:PT6H",
		"X-PUBLISHED-TTL:PT6H",
		...rappels.flatMap((r) => [
			"BEGIN:VEVENT",
			`UID:${r.id}@relance.skrim.dev`,
			`DTSTAMP:${horodatage}`,
			...bornesIcs(r.date, r.heure),
			`SUMMARY:${echapper(`${typesRappel[r.type]} : ${r.titre}`)}`,
			...(r.lieu ? [`LOCATION:${echapper(r.lieu)}`] : []),
			"END:VEVENT",
		]),
		"END:VCALENDAR",
	]
		.map(plier)
		.join("\r\n")
		.concat("\r\n");
}

async function agendaDuCompte(env: Env, userId: string) {
	const rappels = await bd(env)
		.select({
			id: rappel.id,
			type: rappel.type,
			titre: rappel.titre,
			date: rappel.date,
			heure: rappel.heure,
			lieu: rappel.lieu,
		})
		.from(rappel)
		.where(and(eq(rappel.userId, userId), eq(rappel.statut, "a_faire")))
		.orderBy(asc(rappel.date));
	return calendrierIcs(rappels as Parameters<typeof calendrierIcs>[0]);
}

const adresseAgenda = (env: Env, jeton: string | null | undefined) =>
	jeton ? `${env.BETTER_AUTH_URL}/api/agenda/${jeton}` : null;

// Sans session : une application d'agenda ne se connecte pas. Le jeton secret de l'adresse fait foi.
export const routesAgenda = new Hono<Contexte>().get("/:jeton", async (c) => {
	const p = await bd(c.env)
		.select({ userId: preference.userId })
		.from(preference)
		.where(eq(preference.agendaJeton, c.req.param("jeton")))
		.get();
	if (!p) return c.json({ message: "Agenda introuvable." }, 404);
	return c.body(await agendaDuCompte(c.env, p.userId), 200, {
		"content-type": "text/calendar; charset=utf-8",
		"cache-control": "private, no-store",
		"x-robots-tag": "noindex",
	});
});

export const routesRappels = new Hono<Contexte>()
	.use(exigerSession)
	.get("/export.ics", async (c) =>
		c.body(await agendaDuCompte(c.env, c.var.userId), 200, {
			"content-type": "text/calendar; charset=utf-8",
			"content-disposition": 'attachment; filename="relance-rappels.ics"',
		}),
	)
	.get("/abonnement", async (c) => {
		const p = await bd(c.env)
			.select({ jeton: preference.agendaJeton })
			.from(preference)
			.where(eq(preference.userId, c.var.userId))
			.get();
		return c.json({ adresse: adresseAgenda(c.env, p?.jeton) });
	})
	// Crée l'adresse, ou la remplace : l'ancienne cesse alors de fonctionner.
	.post("/abonnement", async (c) => {
		const agendaJeton = Array.from(
			crypto.getRandomValues(new Uint8Array(32)),
			(o) => o.toString(16).padStart(2, "0"),
		).join("");
		await bd(c.env)
			.insert(preference)
			.values({ userId: c.var.userId, agendaJeton })
			.onConflictDoUpdate({
				target: preference.userId,
				set: { agendaJeton, updatedAt: new Date() },
			});
		return c.json({ adresse: adresseAgenda(c.env, agendaJeton) }, 201);
	})
	.delete("/abonnement", async (c) => {
		await bd(c.env)
			.update(preference)
			.set({ agendaJeton: null })
			.where(eq(preference.userId, c.var.userId));
		return c.body(null, 204);
	})
	.get("/", async (c) =>
		c.json(
			await bd(c.env)
				.select()
				.from(rappel)
				.where(eq(rappel.userId, c.var.userId))
				.orderBy(asc(rappel.date), asc(rappel.heure)),
		),
	)
	.post("/", async (c) => {
		const r = rappelSchema.safeParse(await c.req.json().catch(() => null));
		if (!r.success)
			return c.json({ message: "Type, titre ou date invalide." }, 400);
		const { candidatureId, ...reste } = r.data;
		if (candidatureId) {
			const cand = await bd(c.env)
				.select({ id: candidature.id })
				.from(candidature)
				.where(
					and(
						eq(candidature.id, candidatureId),
						eq(candidature.userId, c.var.userId),
					),
				)
				.get();
			if (!cand) return c.json({ message: "Candidature introuvable." }, 400);
		}
		const id = crypto.randomUUID();
		await bd(c.env)
			.insert(rappel)
			.values({
				...reste,
				id,
				userId: c.var.userId,
				candidatureId: candidatureId || null,
			});
		return c.json({ id }, 201);
	})
	.patch("/:id", async (c) => {
		const r = modificationRappelSchema.safeParse(
			await c.req.json().catch(() => null),
		);
		if (!r.success) return c.json({ message: "Modification invalide." }, 400);
		const lignes = await bd(c.env)
			.update(rappel)
			// Une nouvelle date (report) donnera lieu à un nouvel e-mail.
			.set({
				...r.data,
				...(r.data.date && { emailEnvoye: false }),
				updatedAt: new Date(),
			})
			.where(duCompte(c))
			.returning({ id: rappel.id });
		if (!lignes.length) return c.json({ message: "Rappel introuvable." }, 404);
		return c.body(null, 204);
	})
	.delete("/:id", async (c) => {
		const lignes = await bd(c.env)
			.delete(rappel)
			.where(duCompte(c))
			.returning({ id: rappel.id });
		if (!lignes.length) return c.json({ message: "Rappel introuvable." }, 404);
		return c.body(null, 204);
	});

export const routesReglages = new Hono<Contexte>()
	.use(exigerSession)
	.get("/", async (c) => c.json(await lireReglages(c.env, c.var.userId)))
	.put("/", async (c) => {
		const r = reglagesSchema.safeParse(await c.req.json().catch(() => null));
		if (!r.success) return c.json({ message: "Réglages invalides." }, 400);
		await bd(c.env)
			.insert(preference)
			.values({ userId: c.var.userId, ...r.data })
			.onConflictDoUpdate({
				target: preference.userId,
				set: { ...r.data, updatedAt: new Date() },
			});
		return c.json(r.data);
	});

// Les crons sont en UTC : on en déclare deux (5 h et 6 h) et on n'envoie qu'à 7 h à Paris, été comme hiver.
export const doitEnvoyer = (maintenant: Date) =>
	Number(
		new Intl.DateTimeFormat("en-GB", {
			timeZone: "Europe/Paris",
			hour: "2-digit",
			hourCycle: "h23",
		}).format(maintenant),
	) === 7;

const dateFr = (iso: string) => iso.split("-").reverse().join("/");

// Les identifiants passent en un seul paramètre JSON : D1 en refuse plus de 100 par requête.
const marquerEnvoyes = (env: Env, ids: string[]) =>
	bd(env)
		.update(rappel)
		.set({ emailEnvoye: true })
		.where(
			sql`${rappel.id} in (select value from json_each(${JSON.stringify(ids)}))`,
		);

// Un e-mail par compte avec ses rappels du jour et en retard pas encore envoyés, et ses entretiens du lendemain.
// shortcut: l'annonce de la veille n'est pas marquée en base ; si Cloudflare lançait deux fois le même cron, elle partirait deux fois.
// L'offre gratuite limite une exécution à 50 appels sortants (Brevo) et 50 requêtes à la base.
// shortcut: au-delà de 45 comptes le même matin, les suivants reçoivent leur e-mail le lendemain ; passer à l'offre payante ou à une file d'attente avant.
const ENVOIS_MAX = 45;

export async function envoyerRappels(
	env: Env,
	aujourdhui: string,
	envoisMax = ENVOIS_MAX,
) {
	const db = bd(env);
	const demain = ajouterJours(aujourdhui, 1);
	const dus = await db
		.select({
			id: rappel.id,
			userId: rappel.userId,
			type: rappel.type,
			titre: rappel.titre,
			date: rappel.date,
			heure: rappel.heure,
			lieu: rappel.lieu,
			email: user.email,
			emailsRappel: preference.emailsRappel,
			entreprise: entreprise.nom,
		})
		.from(rappel)
		.innerJoin(user, eq(user.id, rappel.userId))
		.leftJoin(preference, eq(preference.userId, rappel.userId))
		.leftJoin(candidature, eq(candidature.id, rappel.candidatureId))
		.leftJoin(entreprise, eq(entreprise.id, candidature.entrepriseId))
		.where(
			and(
				eq(rappel.statut, "a_faire"),
				eq(rappel.emailEnvoye, false),
				lte(rappel.date, demain),
				or(lte(rappel.date, aujourdhui), eq(rappel.type, "entretien")),
			),
		)
		.orderBy(asc(rappel.date), asc(rappel.heure));

	// E-mails désactivés : on marque ces rappels comme traités, sinon ils partiraient tous d'un coup à la réactivation.
	const silencieux = dus
		.filter((r) => r.emailsRappel === false && r.date <= aujourdhui)
		.map((r) => r.id);
	if (silencieux.length) await marquerEnvoyes(env, silencieux);
	const parCompte = Map.groupBy(
		dus.filter((r) => r.emailsRappel !== false),
		(r) => r.email,
	);
	const envoyes: string[] = [];
	for (const [email, rappels] of [...parCompte].slice(0, envoisMax)) {
		const lignes = rappels.map(
			(r) =>
				`- ${typesRappel[r.type as keyof typeof typesRappel] ?? r.type} : ${r.titre}${r.entreprise ? ` (${r.entreprise})` : ""}${r.date < aujourdhui ? `, prévu le ${dateFr(r.date)}` : r.date === demain ? ", demain" : ""}${r.heure ? ` à ${r.heure}` : ""}${r.lieu ? `, ${r.lieu}` : ""}`,
		);
		try {
			await sendEmail({
				to: email,
				subject:
					rappels[0].date === demain
						? "Relance : entretien demain"
						: rappels.length > 1
							? `Relance : ${rappels.length} rappels`
							: "Relance : un rappel aujourd'hui",
				text: `Bonjour,\n\nVos rappels sur Relance :\n${lignes.join("\n")}\n\nPour les voir : ${env.BETTER_AUTH_URL}/rappels\nPour ne plus recevoir ces e-mails : ${env.BETTER_AUTH_URL}/parametres\n\nRelance`,
			});
			// Un entretien annoncé la veille est rappelé aussi le matin même.
			envoyes.push(
				...rappels.filter((r) => r.date <= aujourdhui).map((r) => r.id),
			);
		} catch (e) {
			// Un envoi raté ne bloque pas les autres comptes ; il sera retenté demain.
			console.error("Rappels non envoyés", e);
		}
	}
	// Une seule requête pour tous les rappels envoyés, au lieu d'une par compte.
	if (envoyes.length) await marquerEnvoyes(env, envoyes);
}

import { env } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import {
	type ApercuEnvoi,
	type Candidature,
	type Envoi,
	QUOTA_ENVOI,
	type Rappel,
} from "../src/shared/schemas";
import { api, connecter, json } from "./outils";

async function creer(cookie: string, chemin: string, corps: unknown) {
	const res = await api(cookie, chemin, { method: "POST", ...json(corps) });
	expect(res.status).toBe(201);
	return (await res.json<{ id: string }>()).id;
}

async function preparer(email: string, avecContact = true) {
	const cookie = await connecter(email);
	const entrepriseId = await creer(cookie, "/entreprises", {
		nom: "Atelier inventé",
	});
	const contactId = avecContact
		? await creer(cookie, "/contacts", {
				entrepriseId,
				nom: "Dominique Recruteur",
				email: "recrutement@exemple.test",
			})
		: "";
	const offreId = await creer(cookie, "/offres", {
		entrepriseId,
		intitule: "Alternance développeur web",
		lien: "https://emplois.exemple.test/offre/42",
	});
	const cv = await api(cookie, "/documents/cv?nom=CV%20Camille", {
		method: "POST",
		headers: { "content-type": "application/pdf" },
		body: new TextEncoder().encode("%PDF-1.7\n"),
	});
	const cvId = (await cv.json<{ id: string }>()).id;
	const id = await creer(cookie, "/candidatures", {
		entrepriseId: "",
		offreId,
		contactId,
		cvId,
		lettre: "Madame, Monsieur,",
		reponsesFormulaire: "Pourquoi nous ? Parce que…",
	});
	await api(cookie, "/profil", {
		method: "PUT",
		...json({
			valeurs: {
				nom: "Camille Exemple",
				telephone: "0600000000",
				ville: "Lyon",
			},
			partages: ["nom", "telephone"],
		}),
	});
	return { cookie, id };
}

const apercu = async (cookie: string, id: string, mode: string) =>
	(
		await api(cookie, `/candidatures/${id}/envoi?mode=${mode}`)
	).json<ApercuEnvoi>();
const confirmer = (cookie: string, id: string, mode: string) =>
	api(cookie, `/candidatures/${id}/envoi`, {
		method: "POST",
		...json({ mode }),
	});

it("montre l'aperçu puis conserve exactement ce qui a été transmis", async () => {
	const { cookie, id } = await preparer("envoi-1@exemple.test");
	const a = await apercu(cookie, id, "email");
	expect(a).toMatchObject({
		mode: "email",
		entreprise: "Atelier inventé",
		poste: "Alternance développeur web",
		destinataire: "recrutement@exemple.test",
		lien: "https://emplois.exemple.test/offre/42",
		cv: "CV Camille",
		lettre: "Madame, Monsieur,",
		reponses: "Pourquoi nous ? Parce que…",
		manquants: [],
		bloquant: "",
	});
	// La ville n'est pas partagée ; l'adresse e-mail l'est forcément pour un e-mail.
	expect(a.coordonnees).toEqual([
		{ libelle: "Nom et prénom", valeur: "Camille Exemple" },
		{ libelle: "Adresse e-mail", valeur: "envoi-1@exemple.test" },
		{ libelle: "Téléphone", valeur: "0600000000" },
	]);
	expect((await apercu(cookie, id, "site")).destinataire).toBe(
		"emplois.exemple.test",
	);

	const res = await confirmer(cookie, id, "email");
	expect(res.status).toBe(200);
	const [c] = await (await api(cookie, "/candidatures")).json<Candidature[]>();
	expect(c).toMatchObject({ statut: "envoyee", canal: "E-mail" });
	const { manquants: _m, bloquant: _b, ...attendu } = a;
	expect(c.envoi).toEqual(attendu satisfies Envoi);
	// La relance automatique est proposée, comme pour un envoi manuel.
	const rappels = await (await api(cookie, "/rappels")).json<Rappel[]>();
	expect(
		rappels.some((r) => r.candidatureId === id && r.type === "relance"),
	).toBe(true);
	expect((await confirmer(cookie, id, "email")).status).toBe(409);
});

it("accepte un e-mail sans destinataire, bloque le site sans lien et protège les autres comptes", async () => {
	const { cookie, id } = await preparer("envoi-2@exemple.test", false);
	const a = await apercu(cookie, id, "email");
	// Sans contact : la messagerie s'ouvrira sans destinataire, l'envoi n'est pas bloqué.
	expect(a).toMatchObject({ destinataire: "", bloquant: "" });
	expect((await confirmer(cookie, id, "fax")).status).toBe(400);

	const entrepriseId = (
		await (
			await api(cookie, "/entreprises", {
				method: "POST",
				...json({ nom: "Autre entreprise" }),
			})
		).json<{ id: string }>()
	).id;
	const sansLien = (
		await (
			await api(cookie, "/candidatures", {
				method: "POST",
				...json({ entrepriseId, poste: "Candidature spontanée" }),
			})
		).json<{ id: string }>()
	).id;
	expect((await apercu(cookie, sansLien, "site")).bloquant).not.toBe("");
	expect((await confirmer(cookie, sansLien, "site")).status).toBe(400);

	const autre = await connecter("envoi-3@exemple.test");
	expect((await api(autre, `/candidatures/${id}/envoi?mode=site`)).status).toBe(
		404,
	);
	expect((await confirmer(autre, id, "site")).status).toBe(404);

	expect((await confirmer(cookie, id, "email")).status).toBe(200);
});

afterEach(() => vi.restoreAllMocks());

// Intercepte Brevo : aucun e-mail ne part pendant les tests.
function brevo(status = 201) {
	const envois: Record<string, unknown>[] = [];
	vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
		expect(String(url)).toBe("https://api.brevo.com/v3/smtp/email");
		envois.push(JSON.parse(String(init?.body)));
		return Response.json({}, { status });
	});
	return envois;
}
const statutDe = async (cookie: string) =>
	(await (await api(cookie, "/candidatures")).json<Candidature[]>())[0].statut;

it("envoie la candidature avec le CV joint, une seule fois même après un double clic", async () => {
	const { cookie, id } = await preparer("envoi-4@exemple.test");
	const envois = brevo();
	const statuts = await Promise.all([
		confirmer(cookie, id, "relance"),
		confirmer(cookie, id, "relance"),
	]);
	expect(statuts.map((r) => r.status).sort()).toEqual([200, 409]);
	expect(envois).toHaveLength(1);
	expect(envois[0]).toMatchObject({
		sender: {
			name: "Camille Exemple (via Relance)",
			email: "relance@skrim.dev",
		},
		replyTo: { name: "Camille Exemple", email: "envoi-4@exemple.test" },
		to: [{ email: "recrutement@exemple.test" }],
		subject: "Candidature : Alternance développeur web",
		attachment: [{ name: "CV Camille.pdf", content: btoa("%PDF-1.7\n") }],
	});
	expect(envois[0].textContent).toContain("Madame, Monsieur,");
	expect(envois[0].textContent).not.toContain("Lyon");
	const [c] = await (await api(cookie, "/candidatures")).json<Candidature[]>();
	expect(c).toMatchObject({
		statut: "envoyee",
		canal: "E-mail",
		envoi: { mode: "relance", destinataire: "recrutement@exemple.test" },
	});
	expect(JSON.stringify(c.envoi)).not.toContain("cleCv");
});

it("garde le brouillon si l'e-mail ne part pas, puis permet de réessayer", async () => {
	const { cookie, id } = await preparer("envoi-5@exemple.test");
	vi.spyOn(console, "error").mockImplementation(() => {});
	brevo(500);
	expect((await confirmer(cookie, id, "relance")).status).toBe(502);
	expect(await statutDe(cookie)).toBe("brouillon");
	brevo();
	expect((await confirmer(cookie, id, "relance")).status).toBe(200);
});

it("n'envoie rien si la candidature est incomplète ou la limite du jour atteinte", async () => {
	const { cookie, id } = await preparer("envoi-6@exemple.test");
	const modifier = (corps: unknown) =>
		api(cookie, `/candidatures/${id}`, { method: "PATCH", ...json(corps) });
	const envois = brevo();

	await modifier({ lettre: "Bonjour [à compléter]," });
	expect((await confirmer(cookie, id, "relance")).status).toBe(400);
	await modifier({ lettre: "" });
	expect((await confirmer(cookie, id, "relance")).status).toBe(400);
	await modifier({ lettre: "Bonjour,", cvId: "" });
	expect((await confirmer(cookie, id, "relance")).status).toBe(400);

	const autre = await preparerSansReseau("envoi-7@exemple.test");
	await env.DB.prepare(
		"insert into preference (user_id, envoi_jour, envoi_nombre, created_at, updated_at) select user_id, ?, ?, 0, 0 from application where id = ?",
	)
		.bind(
			new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }),
			QUOTA_ENVOI,
			autre.id,
		)
		.run();
	const encore = brevo();
	expect((await confirmer(autre.cookie, autre.id, "relance")).status).toBe(429);
	expect(await statutDe(autre.cookie)).toBe("brouillon");
	expect([...envois, ...encore]).toEqual([]);
});

async function preparerSansReseau(email: string) {
	vi.restoreAllMocks();
	return preparer(email);
}

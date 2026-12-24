import { env } from "cloudflare:workers";
import { afterEach, expect, it, vi } from "vitest";
import { CRON_ALERTES, verifierAlerte } from "../src/server/alertes";
// @ts-expect-error : « ?raw » est une fonction de Vite, sans types ici.
import config from "../wrangler.jsonc?raw";
import { api, connecter, json } from "./outils";

afterEach(() => vi.restoreAllMocks());

const offre = (id: string) => ({
	identifier: { id, partner_job_id: id },
	workplace: {
		name: "Atelier inventé",
		legal_name: null,
		location: { address: "Lyon" },
	},
	apply: { url: `https://exemple.test/${id}` },
	contract: { start: null },
	offer: { title: `Offre ${id}`, description: "", publication: {} },
});

const enregistrer = async (cookie: string, nom: string) =>
	(
		await (
			await api(cookie, "/recherches", {
				method: "POST",
				...json({ nom, ville: "Lyon" }),
			})
		).json<{ id: string }>()
	).id;
const activer = (cookie: string, id: string) =>
	api(cookie, `/recherche/alertes/${id}`, { method: "PUT" });

it("écrit seulement pour de nouvelles offres, une fois par jour, et ignore une panne", async () => {
	const cookie = await connecter("alerte@exemple.test");
	const id = await enregistrer(cookie, "Dev à Lyon");
	expect((await activer(cookie, id)).status).toBe(204);

	let offres: unknown[] | null = [offre("a")];
	const envois: { sujet: string; texte: string }[] = [];
	vi.spyOn(globalThis, "fetch").mockImplementation(async (entree, init) => {
		const url = String(entree);
		if (url.includes("geo.api.gouv.fr"))
			return Response.json([{ centre: { coordinates: [4.83, 45.76] } }]);
		if (url.includes("apprentissage"))
			return offres
				? Response.json({ jobs: offres, recruiters: [] })
				: new Response("panne", { status: 500 });
		const corps = JSON.parse(String(init?.body));
		expect(corps.to[0].email).toBe("alerte@exemple.test");
		envois.push({ sujet: corps.subject, texte: corps.textContent });
		return Response.json({}, { status: 201 });
	});

	// Premier passage : point de départ, sans e-mail.
	await verifierAlerte(env, "2027-01-01");
	expect(envois).toHaveLength(0);
	offres = [offre("a"), offre("b")];
	// Déjà vérifiée ce jour-là.
	await verifierAlerte(env, "2027-01-01");
	expect(envois).toHaveLength(0);
	await verifierAlerte(env, "2027-01-02");
	expect(envois).toHaveLength(1);
	expect(envois[0].sujet).toContain("1 nouvelle offre pour « Dev à Lyon »");
	expect(envois[0].texte).toContain("Offre b");
	expect(envois[0].texte).not.toContain("Offre a");
	offres = null;
	await verifierAlerte(env, "2027-01-03");
	offres = [offre("a"), offre("b")];
	await verifierAlerte(env, "2027-01-04");
	expect(envois).toHaveLength(1);

	await api(cookie, `/recherche/alertes/${id}`, { method: "DELETE" });
	offres = [offre("c")];
	await verifierAlerte(env, "2027-01-05");
	expect(envois).toHaveLength(1);
});

it("limite à 3 alertes par compte, sur ses propres recherches", async () => {
	const alice = await connecter("alerte-a@exemple.test");
	const ids = [];
	for (const nom of ["1", "2", "3", "4"])
		ids.push(await enregistrer(alice, nom));
	const bob = await connecter("alerte-b@exemple.test");
	expect((await activer(bob, ids[0])).status).toBe(404);
	for (const id of ids.slice(0, 3))
		expect((await activer(alice, id)).status).toBe(204);
	expect((await activer(alice, ids[3])).status).toBe(409);
	expect(await (await api(alice, "/recherche/alertes")).json()).toHaveLength(3);
	expect(await (await api(bob, "/recherche/alertes")).json()).toEqual([]);
	// Supprimer la recherche supprime son alerte.
	await api(alice, `/recherches/${ids[0]}`, { method: "DELETE" });
	expect(await (await api(alice, "/recherche/alertes")).json()).toHaveLength(2);
});

it("garde le même cron dans le code et dans wrangler.jsonc", () => {
	expect(config).toContain(`"${CRON_ALERTES}"`);
});

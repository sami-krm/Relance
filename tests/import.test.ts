import { expect, it } from "vitest";
import { analyserCsv } from "../src/shared/importCsv";
import type {
	Candidature,
	Rappel,
	ResultatImport,
} from "../src/shared/schemas";
import type { Etapes } from "../src/shared/statistiques";
import { api, connecter, json } from "./outils";

const importer = async (cookie: string, lignes: unknown) => {
	const res = await api(cookie, "/compte/import", {
		method: "POST",
		...json({ lignes }),
	});
	return { status: res.status, corps: await res.json<ResultatImport>() };
};

it("lit un tableur français : séparateurs, dates, guillemets, statuts", () => {
	const { lignes, erreurs } = analyserCsv(
		[
			"\uFEFFSociété;Intitulé du poste;Date d'envoi;Statut;Canal;Notes",
			'Atelier;"Dev ""web""; front";3/11/2026;Réponse reçue;e-mail;"ligne 1\nligne 2"',
			"Studio;Designer;;;Téléphone;",
			"Studio;Vendeur;2026-11-02;;;",
			"Studio;;2026-11-02;;;",
			"Studio;Testeur;31/02/2026;;;",
			"Studio;Testeur;;Perdue;;",
			"",
		].join("\r\n"),
	);
	expect(lignes).toMatchObject([
		{
			entreprise: "Atelier",
			poste: 'Dev "web"; front',
			dateEnvoi: "2026-11-03",
			statut: "reponse",
			canal: "E-mail",
			notes: "ligne 1\nligne 2",
		},
		{ statut: "brouillon", canal: "", notes: "Canal : Téléphone" },
		{ statut: "envoyee", dateEnvoi: "2026-11-02" },
	]);
	expect(erreurs).toHaveLength(3);
	expect(erreurs[1]).toContain("date d'envoi illisible");
	expect(analyserCsv("a,b\n1,2").erreurs[0]).toContain("Poste");
});

it("réimporte son propre export, sans doublon ni relance, chacun chez soi", async () => {
	const alice = await connecter("import-a@exemple.test");
	const lignes = [
		{
			poste: "=Dev web",
			entreprise: "Atelier inventé",
			statut: "envoyee",
			dateEnvoi: "2026-11-02",
			canal: "LinkedIn",
			source: "Hellowork",
			lien: "https://exemple.test/a",
			etiquettes: ["front", "Lyon"],
			notes: 'Une "note"; à garder',
		},
		// Même entreprise écrite autrement : elle n'est créée qu'une fois.
		{ poste: "Testeur", entreprise: "ATELIER INVENTE", statut: "entretien" },
	];
	expect(await importer(alice, lignes)).toEqual({
		status: 200,
		corps: { importees: 2, dejaPresentes: 0 },
	});
	expect(
		await (await api(alice, "/entreprises")).json<unknown[]>(),
	).toHaveLength(1);
	expect(await (await api(alice, "/rappels")).json<Rappel[]>()).toEqual([]);
	const [origine] = (
		await (await api(alice, "/candidatures")).json<Candidature[]>()
	).filter((c) => c.poste === "=Dev web");
	expect(origine).toMatchObject({
		canal: "LinkedIn",
		source: "Hellowork",
		etiquettes: ["front", "Lyon"],
		notes: 'Une "note"; à garder',
	});
	expect(
		await (await api(alice, `/candidatures/${origine.id}/historique`)).json(),
	).toMatchObject([{ statut: "envoyee", date: "2026-11-02" }]);
	expect(
		await (await api(alice, "/candidatures/etapes")).json<Etapes[]>(),
	).toMatchObject([{ reponse: true, entretien: true }]);

	const csv = await (await api(alice, "/compte/export.csv")).text();
	const relu = analyserCsv(csv);
	expect(relu.erreurs).toEqual([]);
	expect((await importer(alice, relu.lignes)).corps).toEqual({
		importees: 0,
		dejaPresentes: 2,
	});
	const bob = await connecter("import-b@exemple.test");
	expect((await importer(bob, relu.lignes)).corps.importees).toBe(2);
	expect((await importer(bob, [{ poste: "x" }])).status).toBe(400);
});

it("importe un lot complet de 100 candidatures", async () => {
	const cookie = await connecter("import-c@exemple.test");
	const lignes = Array.from({ length: 100 }, (_, i) => ({
		poste: `Poste ${i}`,
		entreprise: `Entreprise ${i}`,
		statut: "brouillon",
	}));
	expect((await importer(cookie, lignes)).corps.importees).toBe(100);
	expect(
		(await importer(cookie, [...lignes, { ...lignes[0], poste: "Trop" }]))
			.status,
	).toBe(400);
});

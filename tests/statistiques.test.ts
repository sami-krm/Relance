import { expect, it } from "vitest";
import type { Statut } from "../src/shared/schemas";
import {
	joursSansReponse,
	parOrigine,
	statistiques,
} from "../src/shared/statistiques";

// Jeudi 26 novembre 2026 : la semaine commence le lundi 23.
const aujourdhui = "2026-11-26";

it("calcule les chiffres du tableau de bord", () => {
	const s = statistiques(
		[
			{ statut: "brouillon", dateEnvoi: "" },
			{ statut: "envoyee", dateEnvoi: "2026-11-23" },
			{ statut: "entretien", dateEnvoi: "2026-11-22" },
			{ statut: "refusee", dateEnvoi: "2026-10-30" },
			{ statut: "abandonnee", dateEnvoi: "2026-11-02" },
			{ statut: "brouillon", dateEnvoi: "2026-11-24" },
		],
		[
			{ type: "entretien", date: "2026-11-30", statut: "a_faire" },
			{ type: "entretien", date: "2026-11-20", statut: "a_faire" },
			{ type: "relance", date: "2026-11-26", statut: "a_faire" },
			{ type: "relance", date: "2026-11-26", statut: "fait" },
		],
		aujourdhui,
	);
	expect(s).toMatchObject({
		enCours: 2,
		envoyeesSemaine: 1,
		envoyeesMois: 3,
		entretiensAVenir: 1,
		rappelsDuJour: 1,
		rappelsEnRetard: 1,
		reponses: 2,
		tauxReponse: 50,
	});
	expect(s.parStatut.find((p) => p.statut === "brouillon")?.nombre).toBe(2);
});

it("compte les jours sans réponse des seules candidatures en attente", () => {
	const jours = (statut: Statut, dateEnvoi: string) =>
		joursSansReponse({ statut, dateEnvoi }, aujourdhui);
	// Le passage à l'heure d'hiver (25 octobre) ne décale pas le compte.
	expect(jours("envoyee", "2026-10-20")).toBe(37);
	expect(jours("envoyee", aujourdhui)).toBe(0);
	expect(jours("envoyee", "2026-11-30")).toBeNull();
	expect(jours("envoyee", "")).toBeNull();
	expect(jours("refusee", "2026-10-20")).toBeNull();
});

it("ne donne pas de taux de réponse sans candidature envoyée", () => {
	expect(statistiques([], [], aujourdhui).tauxReponse).toBeNull();
});

it("commence la semaine le lundi, même un dimanche", () => {
	const s = statistiques(
		[
			{ statut: "envoyee", dateEnvoi: "2026-11-23" },
			{ statut: "envoyee", dateEnvoi: "2026-11-22" },
		],
		[],
		"2026-11-29",
	);
	expect(s.envoyeesSemaine).toBe(1);
});

it("compte réponses et entretiens par source, même quand le statut actuel les cache", () => {
	const c = (id: string, statut: Statut, source: string) => ({
		id,
		statut,
		source,
		canal: "",
	});
	expect(
		parOrigine(
			[
				c("a", "refusee", "Hellowork"),
				c("b", "envoyee", "Hellowork"),
				c("d", "abandonnee", "Hellowork"),
				c("e", "entretien", ""),
				c("f", "brouillon", "Hellowork"),
			],
			[
				{ id: "a", reponse: true, entretien: true },
				{ id: "d", reponse: true, entretien: false },
			],
			"source",
		),
	).toEqual([
		{ nom: "Hellowork", envoyees: 3, reponses: 2, entretiens: 1 },
		{ nom: "Non précisé", envoyees: 1, reponses: 1, entretiens: 1 },
	]);
});

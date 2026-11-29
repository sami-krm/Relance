import { expect, it } from "vitest";
import { modelesLettre, remplirModele } from "../src/shared/modeles";

it("remplit un modèle avec le profil et la candidature", () => {
	const texte = remplirModele(
		"{nom} vise {poste} chez {entreprise} dès le {dateDebut}.",
		{
			nom: "Camille Exemple",
			poste: "Développeur web",
			entreprise: "Atelier inventé",
			dateDebut: "2027-09-01",
		},
	);
	expect(texte).toBe(
		"Camille Exemple vise Développeur web chez Atelier inventé dès le 1 septembre 2027.",
	);
});

it("laisse « [à compléter] » plutôt que d'inventer", () => {
	expect(remplirModele("En {formation} à {ecole}.", { ecole: "  " })).toBe(
		"En [à compléter] à [à compléter].",
	);
	// Chaque modèle se remplit sans laisser d'accolade.
	for (const m of modelesLettre)
		expect(remplirModele(m.texte, {})).not.toMatch(/[{}]/);
});

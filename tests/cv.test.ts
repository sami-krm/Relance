import { expect, it } from "vitest";
import { analyserCv } from "../src/shared/cv";

const cv = `Camille Exemple
Développeuse web en alternance
06 12 34 56 78 · camille@exemple.test
12 rue Inventée, 69001 Lyon
linkedin.com/in/camille-exemple

FORMATION
BUT Informatique, 2e année
IUT Lyon 1

COMPÉTENCES
• React, TypeScript
• SQL
• Accessibilité web

EXPÉRIENCES
Stage développeur, Atelier inventé`;

it("repère les informations utiles d'un CV", () => {
	expect(analyserCv(cv)).toEqual({
		nom: "Camille Exemple",
		telephone: "06 12 34 56 78",
		lien: "https://linkedin.com/in/camille-exemple",
		ville: "Lyon",
		formation: "BUT Informatique, 2e année",
		ecole: "IUT Lyon 1",
		competences: "React, TypeScript, SQL, Accessibilité web",
	});
});

it("ne propose rien quand le texte ne contient rien de reconnaissable", () => {
	expect(analyserCv("")).toEqual({});
	expect(analyserCv("Bonjour\n12345")).toEqual({});
});

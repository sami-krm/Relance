// Repère, dans le texte d'un CV, des informations qui peuvent préremplir le profil.
// Ce ne sont que des suggestions : l'utilisateur choisit lesquelles appliquer.

export type SuggestionsCv = Partial<
	Record<
		| "nom"
		| "telephone"
		| "lien"
		| "ville"
		| "formation"
		| "ecole"
		| "competences",
		string
	>
>;

const titresSection =
	/^(exp[ée]riences?|formations?|[ée]tudes|dipl[oô]mes?|langues?|centres? d'int[ée]r[eê]ts?|loisirs|projets?|certifications?|r[ée]f[ée]rences?|profil|contact|soft skills|qualit[ée]s)\b/i;

const premiere = (lignes: string[], motif: RegExp) =>
	lignes.find((l) => motif.test(l))?.slice(0, 200);

export function analyserCv(texte: string): SuggestionsCv {
	const lignes = texte
		.split(/\n+/)
		.map((l) => l.replace(/\s+/g, " ").trim())
		.filter(Boolean);
	const s: SuggestionsCv = {};

	const tel = texte.match(/(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/);
	if (tel) s.telephone = tel[0].replace(/[\s.-]/g, " ").trim();

	const lien = texte.match(
		/(?:https?:\/\/)?(?:www\.)?(linkedin\.com\/in\/[\w-]+|github\.com\/[\w-]+)/i,
	);
	if (lien) s.lien = `https://${lien[1]}`;

	// Le nom : souvent la première ligne, deux à quatre mots sans chiffre.
	const nom = lignes
		.slice(0, 5)
		.find(
			(l) =>
				/^[A-Za-zÀ-ÿ'-]+(?: [A-Za-zÀ-ÿ'-]+){1,3}$/.test(l) &&
				!titresSection.test(l),
		);
	if (nom) s.nom = nom;

	const ville = texte.match(
		/\b\d{5}\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ'-]+(?:[ -][A-Za-zÀ-ÿ'-]+)?)/,
	);
	if (ville) s.ville = ville[1];

	const formation = premiere(
		lignes,
		/\b(BUT|BTS|DUT|Licence|Master|Mast[eè]re|Bachelor|MBA|Titre professionnel|CAP|Bac ?\+ ?\d)\b/,
	);
	if (formation) s.formation = formation;
	const ecole = premiere(
		lignes,
		/\b([ÉE]cole|Universit[ée]|IUT|Institut|Lyc[ée]e|Business School|Campus)\b/i,
	);
	if (ecole) s.ecole = ecole;

	// Les compétences : les lignes sous un titre « Compétences », jusqu'au titre suivant.
	const debut = lignes.findIndex((l) => /^comp[ée]tences\b/i.test(l));
	if (debut >= 0) {
		const bloc: string[] = [];
		for (const l of lignes.slice(debut + 1)) {
			if (titresSection.test(l)) break;
			bloc.push(l.replace(/^[•·▪\-–*]\s*/, ""));
		}
		if (bloc.length) s.competences = bloc.join(", ").slice(0, 5000);
	}
	return s;
}

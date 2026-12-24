import {
	canaux,
	type LigneImport,
	libellesStatut,
	ligneImportSchema,
	normaliser,
	type Statut,
} from "./schemas";

// Noms de colonnes reconnus, sans accents ni majuscules. Les premiers sont ceux de l'export de Relance.
const colonnes: Record<string, string[]> = {
	poste: ["poste", "intitule", "intitule du poste", "titre", "offre"],
	entreprise: ["entreprise", "societe", "nom de l entreprise"],
	statut: ["statut", "etat"],
	dateEnvoi: ["date d envoi", "date envoi", "envoyee le", "date"],
	canal: ["canal"],
	source: ["source"],
	lien: ["lien de l offre", "lien", "url"],
	etiquettes: ["etiquettes", "tags"],
	notes: ["notes", "commentaire", "commentaires"],
};
const statutsReconnus = new Map(
	Object.entries(libellesStatut).flatMap(([cle, libelle]) => [
		[cle, cle as Statut],
		[normaliser(libelle), cle as Statut],
	]),
);

// Lecture CSV : guillemets doublés, séparateurs et retours à la ligne entre guillemets.
function lireCellules(texte: string, separateur: string) {
	const lignes: string[][] = [];
	let ligne: string[] = [];
	let valeur = "";
	let cite = false;
	const finCellule = () => {
		ligne.push(valeur);
		valeur = "";
	};
	const finLigne = () => {
		finCellule();
		if (ligne.some((v) => v.trim())) lignes.push(ligne);
		ligne = [];
	};
	for (let i = 0; i < texte.length; i++) {
		const car = texte[i];
		if (cite) {
			if (car !== '"') valeur += car;
			else if (texte[i + 1] === '"') {
				valeur += '"';
				i++;
			} else cite = false;
		} else if (car === '"' && !valeur) cite = true;
		else if (car === separateur) finCellule();
		else if (car === "\n") finLigne();
		else if (car !== "\r") valeur += car;
	}
	finLigne();
	return lignes;
}

// AAAA-MM-JJ ou JJ/MM/AAAA ; une date impossible reste telle quelle et sera refusée par le schéma.
const dateIso = (v: string) => {
	const m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
	return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : v;
};

const libelles: Record<string, string> = {
	poste: "poste manquant ou trop long",
	entreprise: "entreprise manquante ou trop longue",
	dateEnvoi: "date d'envoi illisible",
	lien: "lien invalide",
	etiquettes: "étiquettes trop longues ou trop nombreuses",
	notes: "notes trop longues",
	source: "source trop longue",
};

export function analyserCsv(texte: string): {
	lignes: LigneImport[];
	erreurs: string[];
} {
	const contenu = texte.replace(/^\uFEFF/, "");
	const entete = contenu.split("\n", 1)[0];
	const separateur = [";", "\t", ","].reduce((a, b) =>
		entete.split(b).length > entete.split(a).length ? b : a,
	);
	const [titres = [], ...reste] = lireCellules(contenu, separateur);
	const noms = titres.map(normaliser);
	const position = Object.fromEntries(
		Object.entries(colonnes).map(([cle, alias]) => [
			cle,
			// L'ordre des alias compte : « date d'envoi » passe avant « date ».
			alias.map((a) => noms.indexOf(a)).find((i) => i >= 0) ?? -1,
		]),
	);
	if (position.poste < 0 || position.entreprise < 0)
		return {
			lignes: [],
			erreurs: [
				"Le fichier doit avoir une colonne « Poste » et une colonne « Entreprise » sur sa première ligne.",
			],
		};

	const lignes: LigneImport[] = [];
	const erreurs: string[] = [];
	for (const [i, cellules] of reste.entries()) {
		// L'export protège les formules par une apostrophe : on la retire.
		const lire = (cle: string) =>
			(cellules[position[cle]] ?? "").trim().replace(/^'(?=[=+\-@\t\r])/, "");
		const refuser = (raison: string) =>
			erreurs.push(
				`Candidature ${i + 1}${lire("poste") ? ` (${lire("poste").slice(0, 60)})` : ""} : ${raison}.`,
			);
		const dateEnvoi = dateIso(lire("dateEnvoi"));
		const statut = lire("statut")
			? statutsReconnus.get(normaliser(lire("statut")))
			: dateEnvoi
				? "envoyee"
				: "brouillon";
		if (!statut) {
			refuser(`statut « ${lire("statut")} » inconnu`);
			continue;
		}
		const canal = canaux.find(
			(c) => normaliser(c) === normaliser(lire("canal")),
		);
		const r = ligneImportSchema.safeParse({
			poste: lire("poste"),
			entreprise: lire("entreprise"),
			statut,
			dateEnvoi,
			canal: canal ?? "",
			source: lire("source"),
			lien: lire("lien"),
			etiquettes: lire("etiquettes")
				.split(",")
				.map((e) => e.trim())
				.filter(Boolean),
			// Un canal que Relance ne connaît pas est gardé dans les notes plutôt que perdu.
			notes: [
				lire("notes"),
				!canal && lire("canal") && `Canal : ${lire("canal")}`,
			]
				.filter(Boolean)
				.join("\n"),
		});
		if (r.success) lignes.push(r.data);
		else
			refuser(
				[
					...new Set(
						r.error.issues.map(
							(p) => libelles[String(p.path[0])] ?? "valeur invalide",
						),
					),
				].join(", "),
			);
	}
	return { lignes, erreurs };
}

// Modèles de lettre de motivation proposés par Relance, remplis avec le profil et la candidature.
// Ce qui manque reste visible sous la forme « [à compléter] » : rien n'est inventé.

export type Modele = {
	id: string;
	nom: string;
	description: string;
	texte: string;
};

export const modelesLettre: Modele[] = [
	{
		id: "alternance",
		nom: "Alternance, réponse à une offre",
		description: "Une lettre classique, structurée en trois paragraphes.",
		texte: `Madame, Monsieur,

Actuellement en {formation} à {ecole}, je souhaite effectuer mon alternance au sein de {entreprise}, au poste de {poste}.

Ma formation m'a permis de développer les compétences suivantes : {competences}. Je souhaite aujourd'hui les mettre en pratique et progresser aux côtés de vos équipes. Le rythme de mon alternance est le suivant : {rythme}, à partir du {dateDebut}.

[à compléter : pourquoi cette entreprise et ce poste vous intéressent]

Je serais heureux·se d'échanger avec vous lors d'un entretien. Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.

{nom}
{telephone}`,
	},
	{
		id: "spontanee",
		nom: "Candidature spontanée",
		description: "Pour écrire à une entreprise sans offre publiée.",
		texte: `Madame, Monsieur,

Étudiant·e en {formation} à {ecole}, je recherche une entreprise d'accueil pour mon alternance à partir du {dateDebut}, selon le rythme suivant : {rythme}.

[à compléter : ce qui vous attire chez {entreprise}]

Je pourrais vous apporter mes compétences en {competences}, et serais ravi·e de rejoindre vos équipes sur un poste de {poste}.

Je me tiens à votre disposition pour un échange. Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.

{nom}
{telephone}`,
	},
	{
		id: "courte",
		nom: "Message court",
		description: "Quelques lignes, pour un e-mail ou un formulaire en ligne.",
		texte: `Bonjour,

Je vous adresse ma candidature pour le poste de {poste} en alternance chez {entreprise}. Je suis en {formation} et disponible à partir du {dateDebut} ({rythme}).

Vous trouverez mon CV en pièce jointe. Je reste disponible pour en discuter.

Bien cordialement,
{nom}`,
	},
];

const dateFr = (iso: string) =>
	/^\d{4}-\d{2}-\d{2}$/.test(iso)
		? new Date(`${iso}T00:00`).toLocaleDateString("fr-FR", {
				day: "numeric",
				month: "long",
				year: "numeric",
			})
		: iso;

// Remplace {champ} par la valeur du profil ou de la candidature, ou par « [à compléter] » si elle manque.
export function remplirModele(
	texte: string,
	valeurs: Record<string, string | undefined>,
) {
	return texte.replace(/\{(\w+)\}/g, (_, cle: string) => {
		const v = valeurs[cle]?.trim();
		if (!v) return "[à compléter]";
		return cle === "dateDebut" ? dateFr(v) : v;
	});
}

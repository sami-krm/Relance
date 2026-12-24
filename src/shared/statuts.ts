// À part de schemas.ts : la page d'accueil s'en sert sans charger Zod.
export const statuts = [
	"brouillon",
	"envoyee",
	"reponse",
	"entretien",
	"offre",
	"refusee",
	"abandonnee",
] as const;
export type Statut = (typeof statuts)[number];
export const libellesStatut: Record<Statut, string> = {
	brouillon: "Brouillon",
	envoyee: "Envoyée",
	reponse: "Réponse reçue",
	entretien: "Entretien",
	offre: "Offre reçue",
	refusee: "Refusée",
	abandonnee: "Abandonnée",
};

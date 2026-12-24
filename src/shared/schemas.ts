import { z } from "zod";
import { type Statut, statuts } from "./statuts";

export * from "./statuts";

type Champ = {
	cle: string;
	libelle: string;
	type?: "texte" | "long" | "tel" | "url" | "date" | "nombre" | "choix";
	options?: readonly string[];
};

// Une seule définition du profil : elle sert à la validation dans l'API et au formulaire.
export const sectionsProfil: { titre: string; champs: Champ[] }[] = [
	{
		titre: "Identité et coordonnées",
		champs: [
			{ cle: "nom", libelle: "Nom et prénom" },
			{ cle: "telephone", libelle: "Téléphone", type: "tel" },
			{ cle: "ville", libelle: "Ville" },
			{ cle: "lien", libelle: "LinkedIn ou portfolio", type: "url" },
		],
	},
	{
		titre: "Formation",
		champs: [
			{ cle: "ecole", libelle: "École" },
			{ cle: "formation", libelle: "Formation" },
			{ cle: "diplome", libelle: "Diplôme préparé" },
			{ cle: "anneeEtude", libelle: "Année d'étude" },
		],
	},
	{
		titre: "Alternance",
		champs: [
			{
				cle: "rythme",
				libelle:
					"Rythme (par exemple 3 semaines en entreprise, 1 semaine à l'école)",
			},
			{ cle: "dateDebut", libelle: "Date de début souhaitée", type: "date" },
			{ cle: "dureeContrat", libelle: "Durée du contrat" },
		],
	},
	{
		titre: "Recherche",
		champs: [
			{
				cle: "typeRecherche",
				libelle: "Type de recherche",
				type: "choix",
				options: ["Alternance", "Stage", "Emploi", "Job étudiant", "Autre"],
			},
			{ cle: "metiers", libelle: "Métiers recherchés" },
			{ cle: "secteurs", libelle: "Secteurs" },
			{ cle: "motsCles", libelle: "Mots-clés" },
			{ cle: "localisation", libelle: "Localisation" },
			{ cle: "distanceMax", libelle: "Distance maximale (km)", type: "nombre" },
			{
				cle: "teletravail",
				libelle: "Télétravail",
				type: "choix",
				options: ["Sur place", "Hybride", "Télétravail complet", "Indifférent"],
			},
			{ cle: "remuneration", libelle: "Rémunération souhaitée (facultatif)" },
		],
	},
	{
		titre: "Parcours",
		champs: [
			{ cle: "competences", libelle: "Compétences", type: "long" },
			{ cle: "experiences", libelle: "Expériences", type: "long" },
			{ cle: "projets", libelle: "Projets", type: "long" },
		],
	},
];

const champs = sectionsProfil.flatMap((s) => s.champs);
const vide = z.literal("");

function valeur(c: Champ) {
	switch (c.type) {
		case "long":
			return z.string().max(5000);
		case "choix":
			return z.enum(["", ...(c.options ?? [])]);
		case "nombre":
			return z.string().regex(/^\d{0,4}$/);
		case "date":
			return vide.or(z.iso.date());
		case "url":
			return vide.or(z.url({ protocol: /^https?$/ }).max(300));
		default:
			return z.string().trim().max(200);
	}
}

// « email » vient du compte : seul son partage se règle dans le profil.
export const clesPartageables = ["email", ...champs.map((c) => c.cle)];

export const profilSchema = z.object({
	valeurs: z.object(
		Object.fromEntries(champs.map((c) => [c.cle, valeur(c).optional()])),
	),
	partages: z.array(z.enum(clesPartageables)).max(clesPartageables.length),
});
export type Profil = { valeurs: Record<string, string>; partages: string[] };

export const TAILLE_MAX_CV = 5 * 1024 * 1024;
export const nomDocument = z.string().trim().min(1).max(120);
const contenu = z.string().max(20000);

export const nouveauTexteSchema = z.object({
	type: z.enum(["lettre", "reponse"]),
	nom: nomDocument,
	contenu,
});
export const modificationDocumentSchema = z.object({
	nom: nomDocument.optional(),
	contenu: contenu.optional(),
	parDefaut: z.literal(true).optional(),
});

export type Document = {
	id: string;
	type: "cv" | "lettre" | "reponse";
	nom: string;
	taille: number | null;
	contenu: string | null;
	parDefaut: boolean;
	createdAt: string;
	// Format du fichier pour un CV, null pour un texte.
	format: "pdf" | "docx" | null;
};

// Entreprises, contacts et offres : chaînes vides plutôt que null, pour des formulaires simples.
const requis = z.string().trim().min(1).max(200);
const texte = (max = 200) => z.string().trim().max(max).default("");
// 2000 caractères : les liens des sources d'offres portent souvent de longs paramètres.
const lienWeb = vide.or(z.url({ protocol: /^https?$/ }).max(2000)).default("");
const dateOuVide = vide.or(z.iso.date()).default("");

export const typesContrat = [
	"Alternance",
	"Stage",
	"CDI",
	"CDD",
	"Job étudiant",
	"Autre",
] as const;

export const entrepriseSchema = z.object({
	nom: requis,
	ville: texte(),
	site: lienWeb,
	secteur: texte(),
	notes: texte(5000),
});
export const contactSchema = z.object({
	entrepriseId: z.string().min(1),
	nom: requis,
	role: texte(),
	email: vide.or(z.email().max(200)).default(""),
	telephone: texte(40),
	linkedin: lienWeb,
	notes: texte(5000),
});
export const offreSchema = z.object({
	entrepriseId: z.string().min(1),
	intitule: requis,
	lieu: texte(),
	contrat: z.enum(["", ...typesContrat]).default(""),
	source: texte(),
	lien: lienWeb,
	datePublication: dateOuVide,
	dateLimite: dateOuVide,
	description: texte(20000),
	expiree: z.boolean().default(false),
});

export type Entreprise = z.infer<typeof entrepriseSchema> & { id: string };
export type Contact = z.infer<typeof contactSchema> & { id: string };
export type Offre = z.infer<typeof offreSchema> & {
	id: string;
	sourceId: string;
	createdAt: string;
};

// Candidatures
export const canaux = [
	"Site de l'offre",
	"E-mail",
	"LinkedIn",
	"Sur place",
	"Salon",
] as const;

// Identifiant facultatif : "" veut dire « aucun » (candidature spontanée, pas de contact, pas de CV).
const idFacultatif = z.string().max(64).default("");

export const candidatureSchema = z.object({
	// Déduite de l'offre quand il y en a une.
	entrepriseId: idFacultatif,
	offreId: idFacultatif,
	contactId: idFacultatif,
	cvId: idFacultatif,
	poste: texte(),
	canal: z.enum(["", ...canaux]).default(""),
	statut: z.enum(statuts).default("brouillon"),
	dateEnvoi: dateOuVide,
	source: texte(),
	lien: lienWeb,
	lettre: texte(20000),
	reponsesFormulaire: texte(20000),
	notes: texte(5000),
	etiquettes: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
export const reponseSchema = z.object({
	texte: z.string().trim().min(1).max(20000),
	date: z.iso.date(),
});

export type Candidature = Omit<
	z.infer<typeof candidatureSchema>,
	"offreId" | "contactId" | "cvId"
> & {
	id: string;
	offreId: string | null;
	contactId: string | null;
	cvId: string | null;
	envoi: Envoi | null;
	createdAt: string;
	updatedAt: string;
};
export type Evenement = {
	id: string;
	type: "statut" | "reponse";
	statut: Statut | null;
	texte: string;
	date: string;
	createdAt: string;
};

// Rappels et réglages
export const typesRappel = {
	relance: "Relance",
	entretien: "Entretien",
	date_limite: "Date limite",
	tache: "Tâche",
} as const;
export type TypeRappel = keyof typeof typesRappel;
const typeRappel = z.enum(
	Object.keys(typesRappel) as [TypeRappel, ...TypeRappel[]],
);

const heure = vide.or(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/));

export const rappelSchema = z.object({
	type: typeRappel,
	titre: requis,
	date: z.iso.date(),
	heure: heure.default(""),
	lieu: texte(500),
	candidatureId: idFacultatif,
});
export const modificationRappelSchema = z.object({
	titre: requis.optional(),
	date: z.iso.date().optional(),
	heure: heure.optional(),
	lieu: z.string().trim().max(500).optional(),
	statut: z.enum(["a_faire", "fait"]).optional(),
});
export type Rappel = {
	id: string;
	type: TypeRappel;
	titre: string;
	date: string;
	heure: string;
	lieu: string;
	candidatureId: string | null;
	statut: "a_faire" | "fait";
	emailEnvoye: boolean;
};

export const reglagesSchema = z.object({
	delaiRelance: z.number().int().min(1).max(60),
	delaiSansReponse: z.number().int().min(7).max(120),
	emailsRappel: z.boolean(),
});
export type Reglages = z.infer<typeof reglagesSchema>;
export const reglagesParDefaut: Reglages = {
	delaiRelance: 7,
	delaiSansReponse: 21,
	emailsRappel: true,
};

// Ajoute des jours à une date AAAA-MM-JJ (sans fuseau horaire).
export function ajouterJours(iso: string, jours: number) {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + jours);
	return d.toISOString().slice(0, 10);
}

// Recherche d'offres (V1.5) : les offres des sources officielles, ramenées à un même format.
// France Travail ne publie plus son API Offres d'emploi : ses offres arrivent via La bonne alternance.
export const sourcesOffres = ["La bonne alternance"] as const;
export type SourceOffres = (typeof sourcesOffres)[number];

export const rechercheSchema = z.object({
	motsCles: z.string().trim().max(200).default(""),
	ville: z.string().trim().max(100).default(""),
	distance: z.coerce.number().int().min(0).max(200).default(30),
});

export const rechercheEnregistreeSchema = z.object({
	nom: z.string().trim().min(1).max(100),
	motsCles: z.string().trim().max(200).default(""),
	ville: z.string().trim().max(100).default(""),
	distance: z.number().int().min(0).max(200).default(30),
	debut: dateOuVide,
});
export type RechercheEnregistree = z.infer<
	typeof rechercheEnregistreeSchema
> & { id: string };
export const ALERTES_MAX = 3;

export type OffreTrouvee = {
	source: SourceOffres;
	idSource: string;
	intitule: string;
	entreprise: string;
	lieu: string;
	lien: string;
	datePublication: string;
	dateDebut: string;
	description: string;
};

// Offre ajoutée depuis son lien : l'adresse de la page sert d'identifiant, pour repérer les doublons.
export const SOURCE_LIEN = "Lien de l'offre";

export const offreTrouveeSchema = z.object({
	source: z.enum([...sourcesOffres, SOURCE_LIEN]),
	idSource: z.string().min(1).max(2000),
	intitule: requis,
	entreprise: requis,
	lieu: texte(),
	lien: lienWeb,
	datePublication: dateOuVide,
	dateDebut: dateOuVide,
	dateLimite: dateOuVide,
	description: texte(20000),
});

export const lienSchema = z.object({
	url: z.url({ protocol: /^https?$/ }).max(2000),
});

// Champs lus sur la page d'une offre ; vides quand la page ne les donne pas.
export type OffreLue = {
	intitule: string;
	entreprise: string;
	lieu: string;
	datePublication: string;
	dateLimite: string;
	description: string;
};

export const normaliser = (s: string) =>
	s
		.toLowerCase()
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.replace(/[^a-z0-9]+/g, " ")
		.trim();

// Doublon : même identifiant à la source, ou même entreprise, même intitulé et même ville.
// Le lieu d'une source est souvent une adresse complète : « paris » se retrouve dans « 41 rue legendre 75017 paris ».
export function memeOffre(
	a: {
		source: string;
		idSource: string;
		entreprise: string;
		intitule: string;
		lieu: string;
	},
	b: {
		source: string;
		idSource: string;
		entreprise: string;
		intitule: string;
		lieu: string;
	},
) {
	if (a.idSource && a.source === b.source && a.idSource === b.idSource)
		return true;
	if (
		normaliser(a.entreprise) !== normaliser(b.entreprise) ||
		normaliser(a.intitule) !== normaliser(b.intitule)
	)
		return false;
	const [la, lb] = [normaliser(a.lieu), normaliser(b.lieu)];
	return !la || !lb || la.includes(lb) || lb.includes(la);
}

export const cleOffre = (o: {
	entreprise: string;
	intitule: string;
	lieu: string;
}) => [o.entreprise, o.intitule, o.lieu].map(normaliser).join("|");

export type ResultatRecherche = {
	offres: OffreTrouvee[];
	// Métiers du ROME reconnus à partir des mots-clés, affichés pour que la recherche reste compréhensible.
	metiers: string[];
	sources: { nom: SourceOffres; ok: boolean; message?: string }[];
	avertissement?: string;
};

// Brouillons par IA (V2) : jamais de CV, toujours modifiables.
export const typesBrouillon = {
	lettre: "Lettre de motivation",
	relance: "E-mail de relance",
	spontanee: "E-mail de candidature spontanée",
	reponses: "Réponses aux questions",
} as const;
export type TypeBrouillon = keyof typeof typesBrouillon;
export const QUOTA_IA = 10;

export const brouillonSchema = z.object({
	type: z.enum(
		Object.keys(typesBrouillon) as [TypeBrouillon, ...TypeBrouillon[]],
	),
	candidatureId: z.string().min(1),
	questions: z.string().trim().max(3000).default(""),
});

export type EtatIa = { accord: boolean; restant: number; quota: number };
// Exactement ce qui part vers le service d'IA, montré à l'utilisateur avant envoi.
export type DonneesIa = {
	service: string;
	profil: { libelle: string; valeur: string }[];
	candidature: { libelle: string; valeur: string }[];
};

// Candidature assistée (V2) : l'utilisateur relit, puis Relance envoie l'e-mail ou l'utilisateur postule lui-même.
export const QUOTA_ENVOI = 10;
export const modesEnvoi = {
	relance: "E-mail envoyé par Relance, avec votre CV",
	email: "E-mail préparé, envoyé depuis votre messagerie",
	site: "Candidature sur le site de l'offre",
} as const;
export type ModeEnvoi = keyof typeof modesEnvoi;
export type Envoi = {
	mode: ModeEnvoi;
	date: string;
	entreprise: string;
	poste: string;
	destinataire: string;
	lien: string;
	cv: string;
	lettre: string;
	reponses: string;
	coordonnees: { libelle: string; valeur: string }[];
};
export type ApercuEnvoi = Envoi & {
	manquants: string[];
	// Sans destinataire (e-mail du contact ou lien de l'offre), l'envoi ne peut pas être confirmé.
	bloquant: string;
};

// Entreprises qui recrutent (La Bonne Boîte), pour les candidatures spontanées.
export type EntrepriseTrouvee = {
	id: string;
	nom: string;
	ville: string;
	secteur: string;
	effectif: string;
	fortPotentiel: boolean;
};
export type ResultatEntreprises = {
	entreprises: EntrepriseTrouvee[];
	metiers: string[];
	message?: string;
};

// Import de candidatures depuis un tableur : le navigateur lit le fichier, l'API reçoit des lignes propres.
export const IMPORT_PAR_LOT = 100;
export const ligneImportSchema = z.object({
	poste: requis,
	entreprise: requis,
	statut: z.enum(statuts),
	dateEnvoi: dateOuVide,
	canal: z.enum(["", ...canaux]).default(""),
	source: texte(),
	lien: lienWeb,
	etiquettes: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
	notes: texte(5000),
});
export type LigneImport = z.infer<typeof ligneImportSchema>;
export const importSchema = z.object({
	lignes: z.array(ligneImportSchema).min(1).max(IMPORT_PAR_LOT),
});
export type ResultatImport = { importees: number; dejaPresentes: number };

import { type ReactNode, useEffect, useState } from "react";
import {
	Link,
	Navigate,
	NavLink,
	Outlet,
	ScrollRestoration,
	useLocation,
} from "react-router";
import { libellesStatut, type Statut } from "../shared/statuts";
import { authClient } from "./auth";
import { InviteInstallation } from "./installation";

/* ------------------------------------------------------------------ *
 * Styles partagés : chaque classe a sa version claire et sa version
 * sombre (préfixe dark:). Pilules pour les actions, surfaces douces.
 * ------------------------------------------------------------------ */
export const bouton =
	"inline-flex items-center justify-center gap-2 self-start rounded-full bg-zinc-950 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-black dark:hover:bg-white/85";
export const boutonSecondaire =
	"inline-flex items-center justify-center gap-2 rounded-full border border-zinc-950/10 bg-white px-4 py-1.5 text-sm font-medium text-zinc-900 shadow-xs transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/12 dark:bg-white/[0.04] dark:text-white dark:shadow-none dark:hover:bg-white/10";
export const champ =
	"rounded-xl border border-zinc-950/10 bg-white px-3 py-2 text-zinc-900 shadow-xs placeholder:text-zinc-400 focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20 focus:outline-none dark:border-white/10 dark:bg-white/[0.03] dark:text-white dark:[color-scheme:dark] dark:shadow-none dark:placeholder:text-white/35 dark:focus:border-accent-400/60";
export const discret = "text-zinc-600 dark:text-white/55";
export const alerte =
	"rounded-xl border border-[#FBD9E3] bg-[#FDF1F4] px-3 py-2 text-sm text-[#A61E4D] dark:border-[#56202E] dark:bg-[#321019] dark:text-[#FB91B5]";
export const succes =
	"rounded-xl border border-[#D1F4DF] bg-[#EAFBF0] px-3 py-2 text-sm text-[#15803D] dark:border-[#1C4A30] dark:bg-[#0F2A1C] dark:text-[#6EE7B7]";
export const carte =
	"flex flex-col gap-2 rounded-2xl border border-zinc-950/[0.08] bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:border-white/10 dark:bg-transparent dark:bg-[radial-gradient(80%_100%_at_0%_0%,rgba(255,255,255,0.06),rgba(255,255,255,0.015))] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)]";
export const lien =
	"font-medium text-accent-700 underline decoration-accent-700/30 hover:decoration-current dark:text-accent-300 dark:decoration-accent-300/40";

export const dateFr = (iso: string) =>
	iso ? new Date(`${iso}T00:00`).toLocaleDateString("fr-FR") : "";

/* ------------------------------------------------------------------ *
 * Badges (BadgesKit) : pilule, bordure fine, icône, tons clair/sombre.
 * Texte clair un peu assombri par rapport au kit pour un contraste AA.
 * ------------------------------------------------------------------ */
export type Ton =
	| "neutre"
	| "succes"
	| "erreur"
	| "attention"
	| "info"
	| "violet"
	| "orange"
	| "indigo";
const tons: Record<Ton, string> = {
	neutre:
		"bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7] dark:bg-[#27272A] dark:text-[#D4D4D8] dark:border-[#3F3F46]",
	succes:
		"bg-[#EAFBF0] text-[#15803D] border-[#D1F4DF] dark:bg-[#0F2A1C] dark:text-[#6EE7B7] dark:border-[#1C4A30]",
	erreur:
		"bg-[#FDF1F4] text-[#BE185D] border-[#FBD9E3] dark:bg-[#321019] dark:text-[#FB91B5] dark:border-[#56202E]",
	attention:
		"bg-[#FFF9E6] text-[#92400E] border-[#FCEFC7] dark:bg-[#2E2410] dark:text-[#FCD34D] dark:border-[#4D3D14]",
	info: "bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE] dark:bg-[#0E1F36] dark:text-[#93C5FD] dark:border-[#1E3A5F]",
	violet:
		"bg-[#FAF5FF] text-[#7E22CE] border-[#F3E8FF] dark:bg-[#271A38] dark:text-[#D8B4FE] dark:border-[#3E2A57]",
	orange:
		"bg-[#FFF4ED] text-[#C2410C] border-[#FFE4D5] dark:bg-[#2E1A0E] dark:text-[#FDBA86] dark:border-[#4A2A15]",
	indigo:
		"bg-[#EEF1FF] text-[#4338CA] border-[#E0E4FF] dark:bg-[#1A1F3A] dark:text-[#A5B4FC] dark:border-[#2E335C]",
};
type IconeBadge = "point" | "coche" | "croix" | "moins" | "aucune";
const tracesBadge: Partial<Record<IconeBadge, string>> = {
	coche: "M3 8.3L6.3 11.6L13 4.3",
	croix: "M4 4L12 12M12 4L4 12",
	moins: "M3.5 8H12.5",
};

export function Badge({
	ton = "neutre",
	icone = "point",
	taille = "md",
	children,
}: {
	ton?: Ton;
	icone?: IconeBadge;
	taille?: "sm" | "md";
	children: ReactNode;
}) {
	const dims =
		taille === "sm"
			? "h-[22px] gap-1 px-[9px] text-[11px]"
			: "h-[27px] gap-[5px] px-[11px] text-[12.5px]";
	return (
		<span
			className={`inline-flex shrink-0 items-center justify-center rounded-full border leading-none font-semibold tracking-[-0.01em] whitespace-nowrap ${dims} ${tons[ton]}`}
		>
			{icone === "point" && (
				<span
					aria-hidden="true"
					className="size-1.5 shrink-0 rounded-full bg-current"
				/>
			)}
			{tracesBadge[icone] && (
				<svg
					aria-hidden="true"
					viewBox="0 0 16 16"
					fill="none"
					className="size-3 shrink-0"
				>
					<path
						d={tracesBadge[icone]}
						stroke="currentColor"
						strokeWidth="1.8"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</svg>
			)}
			{children}
		</span>
	);
}

// Un ton et une icône par statut : la couleur n'est jamais seule, le libellé l'accompagne toujours.
export const tonStatut: Record<Statut, [Ton, IconeBadge]> = {
	brouillon: ["neutre", "point"],
	envoyee: ["info", "point"],
	reponse: ["violet", "point"],
	entretien: ["attention", "point"],
	offre: ["succes", "coche"],
	refusee: ["erreur", "croix"],
	abandonnee: ["neutre", "moins"],
};
export const pastilleStatut: Record<Statut, string> = {
	brouillon: "bg-zinc-400 dark:bg-zinc-500",
	envoyee: "bg-[#2563EB] dark:bg-[#93C5FD]",
	reponse: "bg-[#9333EA] dark:bg-[#D8B4FE]",
	entretien: "bg-[#D97706] dark:bg-[#FCD34D]",
	offre: "bg-[#16A34A] dark:bg-[#6EE7B7]",
	refusee: "bg-[#D6336C] dark:bg-[#FB91B5]",
	abandonnee: "bg-zinc-300 dark:bg-zinc-600",
};

export function BadgeStatut({
	statut,
	taille,
}: {
	statut: Statut;
	taille?: "sm" | "md";
}) {
	const [ton, icone] = tonStatut[statut];
	return (
		<Badge ton={ton} icone={icone} taille={taille}>
			{libellesStatut[statut]}
		</Badge>
	);
}

/* ------------------------------------------------------------------ *
 * Squelettes (Skeleton, Loading Wireframe) : la forme de la page
 * s'affiche pendant le chargement, avec un reflet qui la balaie.
 * ------------------------------------------------------------------ */
export function Squelette({
	className = "",
	forme = "rect",
}: {
	className?: string;
	forme?: "rect" | "texte" | "cercle";
}) {
	const arrondi =
		forme === "cercle"
			? "rounded-full aspect-square"
			: forme === "texte"
				? "rounded h-3"
				: "rounded-xl";
	return (
		<span
			aria-hidden="true"
			className={`squelette block ${arrondi} ${className}`}
		/>
	);
}

type Gabarit = "liste" | "cartes" | "tableau" | "colonnes" | "formulaire";

export function Chargement({
	texte = "Chargement…",
	gabarit = "liste",
}: {
	texte?: string;
	gabarit?: Gabarit;
}) {
	const lignes = [0, 1, 2, 3];
	return (
		<div role="status" className="flex flex-col gap-5">
			<span className="sr-only">{texte}</span>
			<div className="flex flex-col gap-2">
				<Squelette className="h-8 w-56" />
				<Squelette forme="texte" className="w-80 max-w-full" />
			</div>
			{gabarit === "cartes" && (
				<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					{lignes.map((i) => (
						<Squelette key={i} className="h-28" />
					))}
				</div>
			)}
			{gabarit === "colonnes" && (
				<div className="flex gap-3 overflow-hidden">
					{lignes.map((i) => (
						<div key={i} className="flex w-72 shrink-0 flex-col gap-2">
							<Squelette forme="texte" className="w-24" />
							<Squelette className="h-24" />
							<Squelette className="h-24" />
						</div>
					))}
				</div>
			)}
			{gabarit === "tableau" && (
				<div className="flex flex-col gap-2">
					<Squelette className="h-10" />
					{lignes.map((i) => (
						<Squelette key={i} className="h-8" />
					))}
				</div>
			)}
			{gabarit === "formulaire" && (
				<div className="flex flex-col gap-4">
					{lignes.map((i) => (
						<div key={i} className="flex flex-col gap-2">
							<Squelette forme="texte" className="w-32" />
							<Squelette className="h-10" />
						</div>
					))}
				</div>
			)}
			{gabarit === "liste" && (
				<div className="flex flex-col gap-4">
					{lignes.map((i) => (
						<div key={i} className="flex items-center gap-3">
							<Squelette forme="cercle" className="size-10" />
							<div className="flex grow flex-col gap-2">
								<Squelette forme="texte" className="w-2/3" />
								<Squelette forme="texte" className="w-1/3" />
							</div>
						</div>
					))}
				</div>
			)}
		</div>
	);
}

/* ------------------------------------------------------------------ *
 * Mise en page commune
 * ------------------------------------------------------------------ */
export function EnTete({
	titre,
	description,
	actions,
	retour,
}: {
	titre: ReactNode;
	description?: ReactNode;
	actions?: ReactNode;
	retour?: { vers: string; libelle: string };
}) {
	return (
		<header className="flex flex-col gap-3">
			{retour && (
				<Link
					to={retour.vers}
					className={`self-start text-sm hover:underline ${discret}`}
				>
					← {retour.libelle}
				</Link>
			)}
			<div className="flex flex-wrap items-start gap-x-4 gap-y-3">
				<div className="flex min-w-0 grow basis-64 flex-col gap-1">
					<h1>{titre}</h1>
					{description && (
						<div className={`max-w-prose ${discret}`}>{description}</div>
					)}
				</div>
				{actions && <div className="flex flex-wrap gap-2">{actions}</div>}
			</div>
		</header>
	);
}

// Menu déroulant aux couleurs du site : une carte, une icône, un titre et un chevron qui pivote (voir index.css).
export function Deroulant({
	titre,
	aide,
	icone = "plus",
	ouvert,
	children,
}: {
	titre: ReactNode;
	aide?: ReactNode;
	icone?: "plus" | "aucune";
	ouvert?: boolean;
	children: ReactNode;
}) {
	return (
		<details
			open={ouvert}
			className="group rounded-2xl border border-zinc-950/[0.08] bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors hover:border-zinc-950/15 dark:border-white/10 dark:bg-white/[0.03] dark:shadow-none dark:hover:border-white/20"
		>
			<summary className="rounded-2xl px-5 py-4">
				<span className="flex min-w-0 items-center gap-3">
					{icone === "plus" && (
						<span
							aria-hidden="true"
							className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-500/10 text-lg leading-none text-accent-700 transition-transform group-open:rotate-45 dark:bg-accent-400/15 dark:text-accent-300"
						>
							+
						</span>
					)}
					<span className="flex min-w-0 flex-col">
						<span className="font-semibold">{titre}</span>
						{aide && (
							<span className={`text-sm font-normal ${discret}`}>{aide}</span>
						)}
					</span>
				</span>
			</summary>
			<div className="border-t border-zinc-950/[0.08] px-5 pt-4 pb-5 dark:border-white/10">
				{children}
			</div>
		</details>
	);
}

export function EtatVide({
	titre,
	children,
	action,
}: {
	titre: string;
	children?: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div className="flex flex-col items-start gap-2 rounded-2xl border border-dashed border-zinc-950/15 bg-white/60 p-6 dark:border-white/15 dark:bg-white/[0.02]">
			<p className="font-medium">{titre}</p>
			{children && (
				<p className={`max-w-prose text-sm ${discret}`}>{children}</p>
			)}
			{action && <div className="mt-1">{action}</div>}
		</div>
	);
}

export function Pied() {
	return (
		<footer className={`flex flex-wrap gap-4 py-6 text-sm ${discret}`}>
			<Link to="/mentions-legales" className="hover:underline">
				Mentions légales
			</Link>
			<Link to="/confidentialite" className="hover:underline">
				Confidentialité
			</Link>
			<a href="https://skrim.dev" className="hover:underline">
				skrim.dev
			</a>
		</footer>
	);
}

export function Logo({ reduit = false }: { reduit?: boolean }) {
	return (
		<Link
			to="/tableau"
			className="flex items-center gap-2 font-semibold tracking-tight"
		>
			<img
				src="/icone.svg"
				alt=""
				className="size-8 shrink-0 rounded-lg ring-1 ring-zinc-950/10 dark:ring-white/20"
			/>
			<span className={reduit ? "sr-only" : ""}>Relance</span>
		</Link>
	);
}

/* ------------------------------------------------------------------ *
 * Interrupteur de thème (switch) : soleil / lune, poignée qui glisse.
 * Le choix reste sur cet appareil ; sans choix, on suit le système.
 * ------------------------------------------------------------------ */
export function useTheme() {
	const [sombre, setSombre] = useState(() =>
		document.documentElement.classList.contains("dark"),
	);
	useEffect(() => {
		document.documentElement.classList.toggle("dark", sombre);
	}, [sombre]);
	const basculer = () => {
		const suivant = !sombre;
		setSombre(suivant);
		try {
			localStorage.setItem("relance-theme", suivant ? "sombre" : "clair");
		} catch {}
	};
	return { sombre, basculer };
}

export function InterrupteurTheme() {
	const { sombre, basculer } = useTheme();
	return (
		<button
			type="button"
			role="switch"
			aria-checked={sombre}
			aria-label="Thème sombre"
			onClick={basculer}
			className="relative inline-flex h-8 w-[3.75rem] shrink-0 items-center rounded-full border border-[rgba(40,189,122,0.35)] bg-[rgba(40,189,122,0.18)] transition-colors duration-500 dark:border-white/10 dark:bg-[#1a1919]"
		>
			<span
				aria-hidden="true"
				className="absolute top-[3px] left-[3px] flex size-6 items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-500 ease-[cubic-bezier(.44,0,.56,1)] dark:translate-x-7"
			>
				{sombre ? (
					<svg
						aria-hidden="true"
						viewBox="0 0 24 24"
						className="size-3.5 fill-zinc-900"
					>
						<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
					</svg>
				) : (
					<svg
						aria-hidden="true"
						viewBox="0 0 24 24"
						fill="none"
						stroke="rgb(40,189,122)"
						strokeWidth="2"
						strokeLinecap="round"
						className="size-3.5"
					>
						<circle cx="12" cy="12" r="4" fill="rgb(40,189,122)" />
						<path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
					</svg>
				)}
			</span>
		</button>
	);
}

// Pages publiques (connexion, mentions) : une colonne étroite et centrée.
export const titreSite = "Relance · Suivi de candidatures d'alternance";

// Titre de l'onglet ; sans argument, celui de la page d'accueil.
export function useTitre(titre?: string) {
	useEffect(() => {
		document.title = titre ? `${titre} · Relance` : titreSite;
	}, [titre]);
}

// React place cette balise dans <head> : les pages privées ou sans contenu restent hors de Google.
const pasIndexer = <meta name="robots" content="noindex" />;

export function Page({
	titre,
	children,
}: {
	titre: string;
	children: ReactNode;
}) {
	useTitre(titre);
	return (
		<div className="mx-auto flex min-h-dvh max-w-md flex-col px-4">
			{pasIndexer}
			<div className="flex items-center justify-between pt-8">
				<Logo />
				<InterrupteurTheme />
			</div>
			<main className="flex grow flex-col justify-center gap-4 py-10">
				{children}
			</main>
			<Pied />
		</div>
	);
}

/* ------------------------------------------------------------------ *
 * Barre latérale en dock (Sidebar Dock Menu) : panneau flottant et
 * dépoli, rangé par intention, réductible aux seules icônes.
 * ------------------------------------------------------------------ */
const icones: Record<string, string> = {
	"/tableau": "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
	"/candidatures": "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z",
	"/rappels": "M12 8v4l2.5 2.5M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z",
	"/recherche": "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4",
	"/offres": "M4 7h16v12H4zM9 7V5h6v2M4 12h16",
	"/entreprises": "M4 20V6l6-2v16M10 20V9l10 3v8M4 20h16M14 14h2M14 17h2",
	"/profil":
		"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5",
	"/documents": "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
	"/parametres":
		"M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4",
};

function IconeNav({
	d,
	taille = "size-[18px]",
}: {
	d: string;
	taille?: string;
}) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={`${taille} shrink-0`}
		>
			<path d={d} />
		</svg>
	);
}

/* Icônes des champs de formulaire et des fiches : même trait fin que le menu. */
const tracesChamp = {
	entreprise:
		"M3 21h18M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M15 9h2a2 2 0 0 1 2 2v10M9 7h2M9 11h2M9 15h2",
	poste:
		"M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18",
	lieu: "M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
	document:
		"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h6",
	source: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
	lien: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
	date: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4",
	texte: "M4 6h16M4 10h16M4 14h10M4 18h7",
	personne: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
	email: "M3 6h18v12H3zM3 7l9 6 9-6",
	telephone:
		"M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
	lettre: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
	statut:
		"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
	offre: "M6 3h12v18l-6-4-6 4z",
	secteur: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM8 8h.01",
	role: "M4 5h16v14H4zM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 16a3 3 0 0 1 6 0M14 9h4M14 13h4",
	reponse: "M21 12a8 8 0 0 1-11.6 7.1L4 21l1.9-5.4A8 8 0 1 1 21 12z",
};
const iconeParLibelle: Record<string, keyof typeof tracesChamp> = {
	Entreprise: "entreprise",
	"Intitulé du poste": "poste",
	Poste: "poste",
	Lieu: "lieu",
	Ville: "lieu",
	"Type de contrat": "document",
	Type: "document",
	CV: "document",
	Source: "source",
	"Lien de l'offre": "lien",
	"Site web": "lien",
	LinkedIn: "lien",
	"Site destinataire": "lien",
	"Date de publication": "date",
	"Date limite de candidature": "date",
	"Date d'envoi": "date",
	Description: "texte",
	Notes: "texte",
	Nom: "personne",
	Contact: "personne",
	"Coordonnées partagées": "personne",
	"E-mail": "email",
	Canal: "email",
	"Mode d'envoi": "email",
	Destinataire: "email",
	Téléphone: "telephone",
	Lettre: "lettre",
	"Lettre de motivation": "lettre",
	"Partir d'un modèle de lettre": "lettre",
	"Partir d'une lettre enregistrée": "lettre",
	Statut: "statut",
	Offre: "offre",
	Secteur: "secteur",
	Rôle: "role",
	Réponses: "reponse",
};

// Petite icône devant un libellé connu ; rien pour un libellé inconnu.
export function IconeChamp({ libelle }: { libelle: string }) {
	const nom =
		iconeParLibelle[libelle.replace(/ \((facultatif|obligatoire)\)$/, "")];
	if (!nom) return null;
	return (
		<span className="text-zinc-400 dark:text-white/40">
			<IconeNav d={tracesChamp[nom]} taille="size-4" />
		</span>
	);
}

const groupes: { titre: string; liens: [string, string][] }[] = [
	{
		titre: "Suivi",
		liens: [
			["/tableau", "Tableau de bord"],
			["/candidatures", "Candidatures"],
			["/rappels", "Rappels"],
		],
	},
	{
		titre: "Recherche",
		liens: [
			["/recherche", "Rechercher des offres"],
			["/offres", "Mes offres"],
			["/entreprises", "Entreprises"],
		],
	},
	{
		titre: "Mon dossier",
		liens: [
			["/profil", "Profil"],
			["/documents", "Documents"],
			["/parametres", "Paramètres"],
		],
	},
];

const lienNav =
	(reduit: boolean) =>
	({ isActive }: { isActive: boolean }) =>
		`flex items-center gap-3 rounded-xl text-sm transition-colors ${reduit ? "justify-center p-2.5" : "px-3 py-2"} ${
			isActive
				? "bg-zinc-950/[0.06] font-medium text-zinc-950 dark:bg-white/10 dark:text-white"
				: "text-zinc-600 hover:bg-zinc-950/[0.04] hover:text-zinc-950 dark:text-[rgb(131,135,138)] dark:hover:bg-white/5 dark:hover:text-white"
		}`;

function Navigation({
	reduit = false,
	onNaviguer,
}: {
	reduit?: boolean;
	onNaviguer?: () => void;
}) {
	return (
		<nav aria-label="Navigation principale" className="flex flex-col gap-5">
			<Link
				to="/candidatures/nouvelle"
				onClick={onNaviguer}
				title={reduit ? "Nouvelle candidature" : undefined}
				className={`${bouton} w-full ${reduit ? "px-0" : ""}`}
			>
				{reduit ? (
					<>
						<span aria-hidden="true" className="text-lg leading-none">
							+
						</span>
						<span className="sr-only">Nouvelle candidature</span>
					</>
				) : (
					"Nouvelle candidature"
				)}
			</Link>
			{groupes.map((g) => (
				<div key={g.titre} className="flex flex-col gap-1">
					<p
						className={`px-3 text-[11px] font-semibold tracking-wider uppercase ${discret} ${reduit ? "sr-only" : ""}`}
					>
						{g.titre}
					</p>
					<ul className="flex flex-col gap-0.5">
						{g.liens.map(([vers, libelle]) => (
							<li key={vers}>
								<NavLink
									to={vers}
									className={lienNav(reduit)}
									onClick={onNaviguer}
									title={reduit ? libelle : undefined}
								>
									<IconeNav d={icones[vers]} />
									<span className={reduit ? "sr-only" : ""}>{libelle}</span>
								</NavLink>
							</li>
						))}
					</ul>
				</div>
			))}
		</nav>
	);
}

function Deconnexion({ reduit = false }: { reduit?: boolean }) {
	return (
		<button
			type="button"
			title={reduit ? "Se déconnecter" : undefined}
			className={`flex items-center gap-3 rounded-xl text-left text-sm hover:bg-zinc-950/[0.04] hover:text-zinc-950 dark:hover:bg-white/5 dark:hover:text-white ${discret} ${reduit ? "justify-center p-2.5" : "px-3 py-2"}`}
			onClick={() => authClient.signOut()}
		>
			<IconeNav d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
			<span className={reduit ? "sr-only" : ""}>Se déconnecter</span>
		</button>
	);
}

const panneauDock =
	"border border-zinc-950/[0.08] bg-white/80 backdrop-blur-xl dark:border-white/[0.08] dark:bg-[rgba(15,15,15,0.8)]";

// Pages réservées aux comptes connectés : sans session, retour à la connexion.
export function EspaceConnecte() {
	const session = authClient.useSession();
	const { pathname } = useLocation();
	useTitre(
		pathname === "/candidatures/nouvelle"
			? "Nouvelle candidature"
			: groupes
					.flatMap((g) => g.liens)
					.find(([v]) => pathname.startsWith(v))?.[1],
	);
	const [menu, setMenu] = useState(false);
	const [reduit, setReduit] = useState(() => {
		try {
			return localStorage.getItem("relance-dock") === "reduit";
		} catch {
			return false;
		}
	});
	const basculerDock = () => {
		setReduit(!reduit);
		try {
			localStorage.setItem("relance-dock", reduit ? "ouvert" : "reduit");
		} catch {}
	};
	if (session.isPending)
		return (
			<div className="p-6">
				<Chargement gabarit="cartes" />
			</div>
		);
	if (!session.data) return <Navigate to="/connexion" replace />;
	return (
		<div
			className={`lg:grid lg:min-h-dvh ${reduit ? "lg:grid-cols-[5.5rem_1fr]" : "lg:grid-cols-[17rem_1fr]"}`}
		>
			{pasIndexer}
			<a
				href="#contenu"
				className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-black"
			>
				Aller au contenu
			</a>
			{/* Ordinateur : dock flottant, ouvert ou réduit aux icônes. */}
			<div className="hidden lg:block lg:p-3">
				<aside
					className={`sticky top-3 flex h-[calc(100dvh-1.5rem)] flex-col gap-6 overflow-y-auto rounded-2xl p-4 ${panneauDock}`}
				>
					<div
						className={`flex items-center gap-2 ${reduit ? "flex-col" : "justify-between"}`}
					>
						<Logo reduit={reduit} />
						<button
							type="button"
							onClick={basculerDock}
							aria-label={reduit ? "Agrandir le menu" : "Réduire le menu"}
							title={reduit ? "Agrandir le menu" : "Réduire le menu"}
							className={`rounded-lg p-1.5 hover:bg-zinc-950/[0.05] dark:hover:bg-white/10 ${discret}`}
						>
							<IconeNav
								d={
									reduit
										? "M4 5h16v14H4zM9 5v14M13 10l2 2-2 2"
										: "M4 5h16v14H4zM9 5v14M15 10l-2 2 2 2"
								}
							/>
						</button>
					</div>
					<Navigation reduit={reduit} />
					<div className="mt-auto flex flex-col gap-2">
						<div
							className={`flex items-center gap-3 ${reduit ? "justify-center" : "justify-between px-3"}`}
						>
							<span className={`text-sm ${discret} ${reduit ? "sr-only" : ""}`}>
								Thème sombre
							</span>
							<InterrupteurTheme />
						</div>
						{!reduit && (
							<p className={`truncate px-3 text-xs ${discret}`}>
								{session.data.user.email}
							</p>
						)}
						<Deconnexion reduit={reduit} />
					</div>
				</aside>
			</div>
			{/* Mobile : barre du haut (64 px) et menu déroulant. */}
			<header
				className={`sticky top-0 z-30 border-x-0 border-t-0 lg:hidden ${panneauDock}`}
			>
				<div className="flex h-16 items-center justify-between gap-3 px-4">
					<Logo />
					<div className="flex items-center gap-2">
						<InterrupteurTheme />
						<button
							type="button"
							aria-expanded={menu}
							aria-controls="menu-mobile"
							onClick={() => setMenu(!menu)}
							className={boutonSecondaire}
						>
							{menu ? "Fermer" : "Menu"}
						</button>
					</div>
				</div>
				{menu && (
					<div
						id="menu-mobile"
						className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-zinc-950/[0.08] px-4 py-4 dark:border-white/[0.08]"
					>
						<Navigation onNaviguer={() => setMenu(false)} />
						<div className="mt-4 border-t border-zinc-950/[0.08] pt-2 dark:border-white/[0.08]">
							<Deconnexion />
						</div>
					</div>
				)}
			</header>
			<div className="flex min-w-0 flex-col px-4 sm:px-6 lg:px-8">
				<main
					id="contenu"
					className="mx-auto flex w-full max-w-5xl grow flex-col gap-6 py-6 lg:py-10"
				>
					<Outlet />
				</main>
				<ScrollRestoration />
				<div className="mx-auto w-full max-w-5xl">
					<Pied />
				</div>
			</div>
			<InviteInstallation />
		</div>
	);
}

// Affichée si une page ne se charge pas (hors ligne, par exemple) ou plante.
export function PageErreur() {
	return (
		<Page titre="Erreur">
			<h1 className="text-2xl font-semibold tracking-tight">
				Cette page n'a pas pu s'afficher
			</h1>
			<p>Vérifiez votre connexion, puis rechargez la page.</p>
			<button
				type="button"
				className={bouton}
				onClick={() => window.location.reload()}
			>
				Recharger
			</button>
		</Page>
	);
}

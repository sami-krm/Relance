// L'espace connecté : menu, onglets sur téléphone et cadre commun à toutes les pages privées.
import { useRef, useState } from "react";
import {
	Link,
	Navigate,
	NavLink,
	Outlet,
	ScrollRestoration,
	useLocation,
} from "react-router";
import type { Rappel } from "../shared/schemas";
import { useRessource } from "./api";
import { authClient } from "./auth";
import { InviteInstallation } from "./installation";
import {
	boutonTexte,
	Chargement,
	discret,
	Icone,
	InterrupteurTheme,
	Logo,
	Pied,
	pasIndexer,
	useTitre,
} from "./ui";

const icones: Record<string, string> = {
	"/tableau":
		"M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 9h16M8 2v4M16 2v4M9 15l2 2 4-4",
	"/candidatures": "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z",
	"/rappels": "M12 8v4l2.5 2.5M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9z",
	"/recherche": "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4",
	"/offres": "M6 3h12v18l-6-4-6 4z",
	"/entreprises": "M4 20V6l6-2v16M10 20V9l10 3v8M4 20h16M14 14h2M14 17h2",
	"/profil":
		"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5",
	"/documents": "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
	"/parametres":
		"M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4",
};
const plus = "M12 5v14M5 12h14";

// Rangé par question : où j'en suis, où postuler, avec quoi.
const groupes: { titre: string; liens: [string, string][] }[] = [
	{
		titre: "Suivre",
		liens: [
			["/tableau", "Aujourd'hui"],
			["/candidatures", "Candidatures"],
			["/rappels", "Rappels"],
		],
	},
	{
		titre: "Trouver",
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
const tousLesLiens = groupes.flatMap((g) => g.liens);

// Nombre de rappels en retard ou du jour, à côté du lien qui y mène.
function NombreAFaire({ className }: { className: string }) {
	const rappels = useRessource<Rappel>("/rappels").liste.data ?? [];
	const auj = new Date().toLocaleDateString("sv-SE");
	const n = rappels.filter(
		(r) => r.statut === "a_faire" && r.date <= auj,
	).length;
	if (!n) return null;
	return (
		<span
			className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-marge px-1.5 text-xs font-semibold text-white tabular-nums ${className}`}
		>
			{n}
			<span className="sr-only"> à faire</span>
		</span>
	);
}

function Navigation({ reduit }: { reduit: boolean }) {
	const cache = reduit ? "sr-only" : "";
	return (
		<nav aria-label="Navigation principale" className="flex flex-col gap-5">
			<Link
				to="/candidatures/nouvelle"
				title={reduit ? "Nouvelle candidature" : undefined}
				className="flex min-h-10 items-center justify-center gap-2 rounded-lg bg-white px-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-accent-100"
			>
				<Icone d={plus} />
				<span className={cache}>Nouvelle candidature</span>
			</Link>
			{groupes.map((g) => (
				<div key={g.titre} className="flex flex-col gap-1">
					<p className={`px-3 text-xs font-medium text-white/60 ${cache}`}>
						{g.titre}
					</p>
					<ul className="flex flex-col gap-0.5">
						{g.liens.map(([vers, libelle]) => (
							<li key={vers}>
								<NavLink
									to={vers}
									title={reduit ? libelle : undefined}
									className={({ isActive }) =>
										`relative flex items-center gap-3 rounded-lg text-sm transition-colors ${reduit ? "justify-center p-2.5" : "px-3 py-2"} ${
											isActive
												? "bg-white/12 font-semibold text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-marge-clair"
												: "text-white/75 hover:bg-white/8 hover:text-white"
										}`
									}
								>
									<Icone d={icones[vers]} />
									<span className={cache}>{libelle}</span>
									{vers === "/rappels" && (
										<NombreAFaire
											className={reduit ? "absolute top-0 right-0" : "ml-auto"}
										/>
									)}
								</NavLink>
							</li>
						))}
					</ul>
				</div>
			))}
		</nav>
	);
}

// Sur téléphone, les gestes de tous les jours restent sous le pouce ; le reste est dans « Plus ».
function BarreOnglets({ email }: { email: string }) {
	const { pathname } = useLocation();
	const menu = useRef<HTMLDivElement>(null);
	const autres = tousLesLiens.filter(
		([vers]) => !["/tableau", "/candidatures", "/recherche"].includes(vers),
	);
	const onglet = (actif: boolean) =>
		`relative flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium ${
			actif
				? "text-accent-700 dark:text-accent-300"
				: "text-zinc-600 dark:text-white/60"
		}`;
	const lienOnglet = (vers: string, libelle: string) => (
		<li>
			<NavLink to={vers} className={({ isActive }) => onglet(isActive)}>
				<Icone d={icones[vers]} taille="size-[22px]" />
				{libelle}
				{vers === "/tableau" && (
					<NombreAFaire className="absolute top-1.5 left-1/2 ml-1.5" />
				)}
			</NavLink>
		</li>
	);
	return (
		<>
			<nav
				aria-label="Navigation principale"
				className="barre-onglets fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden dark:border-zinc-800 dark:bg-zinc-900"
			>
				<ul className="mx-auto grid max-w-lg grid-cols-5">
					{lienOnglet("/tableau", "Aujourd'hui")}
					{lienOnglet("/candidatures", "Candidatures")}
					<li className="flex items-center justify-center">
						<Link
							to="/candidatures/nouvelle"
							aria-label="Nouvelle candidature"
							className="flex size-12 items-center justify-center rounded-xl bg-accent-700 text-white dark:bg-accent-300 dark:text-zinc-950"
						>
							<Icone d={plus} taille="size-6" />
						</Link>
					</li>
					{lienOnglet("/recherche", "Offres")}
					<li>
						<button
							type="button"
							popoverTarget="menu-plus"
							className={onglet(
								autres.some(([vers]) => pathname.startsWith(vers)),
							)}
						>
							<Icone d="M4 7h16M4 12h16M4 17h16" taille="size-[22px]" />
							Plus
						</button>
					</li>
				</ul>
			</nav>
			{/* Panneau natif du navigateur : Échap et un appui à côté le ferment. */}
			<div
				ref={menu}
				id="menu-plus"
				popover="auto"
				className="inset-x-0 top-auto bottom-[calc(4rem+env(safe-area-inset-bottom))] w-full max-w-none rounded-t-2xl border-t border-zinc-200 bg-white p-4 text-inherit backdrop:bg-zinc-950/40 lg:hidden dark:border-zinc-800 dark:bg-zinc-900"
			>
				<ul className="grid grid-cols-2 gap-2">
					{autres.map(([vers, libelle]) => (
						<li key={vers}>
							<NavLink
								to={vers}
								onClick={() => menu.current?.hidePopover()}
								className={({ isActive }) =>
									`flex min-h-12 items-center gap-3 rounded-lg border px-3 text-sm font-medium ${
										isActive
											? "border-accent-700 text-accent-700 dark:border-accent-300 dark:text-accent-300"
											: "border-zinc-200 dark:border-zinc-800"
									}`
								}
							>
								<Icone d={icones[vers]} />
								{libelle}
							</NavLink>
						</li>
					))}
				</ul>
				<div className="mt-4 flex items-center justify-between gap-3">
					<span className="text-sm">Thème sombre</span>
					<InterrupteurTheme />
				</div>
				<div className="mt-2 flex items-center justify-between gap-3">
					<span className={`min-w-0 truncate text-xs ${discret}`}>{email}</span>
					<button
						type="button"
						className={`${boutonTexte} shrink-0`}
						onClick={() => authClient.signOut()}
					>
						Se déconnecter
					</button>
				</div>
			</div>
		</>
	);
}

// Sans session, retour à la connexion.
export function EspaceConnecte() {
	const session = authClient.useSession();
	const { pathname } = useLocation();
	useTitre(
		pathname === "/candidatures/nouvelle"
			? "Nouvelle candidature"
			: tousLesLiens.find(([v]) => pathname.startsWith(v))?.[1],
	);
	const [reduit, setReduit] = useState(() => {
		try {
			return localStorage.getItem("relance-dock") === "reduit";
		} catch {
			return false;
		}
	});
	const basculerMenu = () => {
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
	// Le tableau des candidatures a besoin de toute la largeur ; ailleurs, une ligne reste lisible.
	const largeur = pathname === "/candidatures" ? "max-w-[96rem]" : "max-w-5xl";
	const cache = reduit ? "sr-only" : "";
	const libelleMenu = reduit ? "Agrandir le menu" : "Réduire le menu";
	return (
		<div
			className={`lg:grid lg:min-h-dvh ${reduit ? "lg:grid-cols-[4.75rem_1fr]" : "lg:grid-cols-[15rem_1fr]"}`}
		>
			{pasIndexer}
			<a
				href="#contenu"
				className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-black"
			>
				Aller au contenu
			</a>
			{/* Ordinateur : la couverture du cahier, ouverte ou réduite aux icônes. */}
			<div className="hidden bg-zinc-900 lg:block dark:border-r dark:border-zinc-800">
				<aside
					className={`sticky top-0 flex h-dvh flex-col gap-6 overflow-y-auto py-5 text-white ${reduit ? "px-2" : "px-3"}`}
				>
					<div
						className={`flex items-center gap-2 ${reduit ? "flex-col" : "justify-between pl-1"}`}
					>
						<Logo reduit={reduit} />
						<button
							type="button"
							onClick={basculerMenu}
							aria-label={libelleMenu}
							title={libelleMenu}
							className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
						>
							<Icone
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
							<span className={`text-sm text-white/75 ${cache}`}>
								Thème sombre
							</span>
							<InterrupteurTheme />
						</div>
						{!reduit && (
							<p className="truncate px-3 text-xs text-white/60">
								{session.data.user.email}
							</p>
						)}
						<button
							type="button"
							title={reduit ? "Se déconnecter" : undefined}
							className={`flex items-center gap-3 rounded-lg text-left text-sm text-white/75 hover:bg-white/8 hover:text-white ${reduit ? "justify-center p-2.5" : "px-3 py-2"}`}
							onClick={() => authClient.signOut()}
						>
							<Icone d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />
							<span className={cache}>Se déconnecter</span>
						</button>
					</div>
				</aside>
			</div>
			<div className="flex min-w-0 flex-col px-4 max-lg:pb-[calc(4rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8">
				<main
					id="contenu"
					className={`mx-auto flex w-full grow flex-col gap-6 py-6 lg:py-8 ${largeur}`}
				>
					<Outlet />
				</main>
				<ScrollRestoration />
				<div className={`mx-auto w-full ${largeur}`}>
					<Pied />
				</div>
			</div>
			<BarreOnglets email={session.data.user.email} />
			<InviteInstallation />
		</div>
	);
}

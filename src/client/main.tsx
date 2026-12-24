import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/inter";
import "./index.css";
import { Accueil } from "./accueil";
import { EspaceConnecte } from "./espace";
import { PageErreur } from "./ui";

// Après un déploiement, un onglet resté ouvert demande des fichiers qui n'existent plus : on recharge,
// une fois par minute au plus pour ne pas tourner en boucle.
window.addEventListener("vite:preloadError", (e) => {
	const dernier = Number(sessionStorage.getItem("rechargement"));
	if (Date.now() - dernier < 60_000) return;
	sessionStorage.setItem("rechargement", String(Date.now()));
	e.preventDefault();
	window.location.reload();
});

// Chaque page est un fichier chargé à la demande ; seul l'accueil est dans le fichier principal.
const page =
	<M,>(charger: () => Promise<M>, nom: keyof M) =>
	async () => ({ Component: (await charger())[nom] as React.ComponentType });
const candidatures = () => import("./candidatures");
const legal = () => import("./legal");
const pages = () => import("./pages");
const rappels = () => import("./rappels");
const repertoire = () => import("./repertoire");

const router = createBrowserRouter([
	{
		errorElement: <PageErreur />,
		HydrateFallback: () => null,
		children: [
			{ path: "/", element: <Accueil /> },
			{ path: "/connexion", lazy: page(pages, "Connexion") },
			{ path: "/connexion/lien", lazy: page(pages, "LienConnexion") },
			{
				element: <EspaceConnecte />,
				children: [
					{
						path: "/tableau",
						lazy: page(() => import("./tableau"), "PageTableau"),
					},
					{
						path: "/candidatures",
						lazy: page(candidatures, "PageCandidatures"),
					},
					{
						path: "/candidatures/nouvelle",
						lazy: page(candidatures, "PageNouvelleCandidature"),
					},
					{
						path: "/candidatures/:id",
						lazy: page(candidatures, "PageCandidature"),
					},
					{ path: "/rappels", lazy: page(rappels, "PageRappels") },
					{ path: "/parametres", lazy: page(rappels, "PageParametres") },
					{
						path: "/profil",
						lazy: page(() => import("./profil"), "PageProfil"),
					},
					{
						path: "/documents",
						lazy: page(() => import("./documents"), "PageDocuments"),
					},
					{ path: "/entreprises", lazy: page(repertoire, "PageEntreprises") },
					{
						path: "/entreprises/:id",
						lazy: page(repertoire, "PageEntreprise"),
					},
					{ path: "/offres", lazy: page(repertoire, "PageOffres") },
					{
						path: "/recherche",
						lazy: page(() => import("./recherche"), "PageRecherche"),
					},
				],
			},
			{ path: "/mentions-legales", lazy: page(legal, "MentionsLegales") },
			{ path: "/confidentialite", lazy: page(legal, "Confidentialite") },
			{ path: "*", lazy: page(pages, "PageIntrouvable") },
		],
	},
]);
const queryClient = new QueryClient();

// biome-ignore lint/style/noNonNullAssertion: #root est dans index.html
createRoot(document.getElementById("root")!).render(
	<StrictMode>
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>
	</StrictMode>,
);

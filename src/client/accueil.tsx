import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useSearchParams } from "react-router";
import { authClient } from "./auth";
import {
	Badge,
	bouton,
	boutonSecondaire,
	discret,
	Icone,
	InterrupteurTheme,
	Pied,
	succes,
	useTitre,
} from "./ui";

// Page d'accueil publique : la même page de cahier que dans l'application, dates à gauche de la marge rouge.
// Tout ce qui est dit ici existe : pas de chiffres, de logos ni d'avis inventés.

const titreSection = "text-3xl text-balance sm:text-4xl";
const margeRouge = "border-marge/40 dark:border-marge-clair/40";

const suivi: [string, string, string][] = [
	[
		"Jour 0",
		"Vous postulez",
		"Relance rassemble le CV, la lettre et les coordonnées à partager, vous montre l'aperçu complet, puis envoie l'e-mail au recruteur. Vous pouvez aussi postuler vous-même.",
	],
	[
		"J + 7",
		"Toujours rien ? La relance est déjà prévue",
		"Un e-mail à 7 h récapitule vos rappels du jour. Si vous l'acceptez, l'IA vous propose un brouillon à relire.",
	],
	[
		"J + 21",
		"Le silence se voit",
		"La candidature passe au rouge : relancez encore une fois, ou classez-la pour passer à la suite. Les deux délais se règlent.",
	],
	[
		"La veille",
		"Votre entretien est annoncé",
		"Un e-mail la veille et un autre le matin, avec l'heure et le lieu ou le lien de la visio.",
	],
];

const fonctionnalites: { titre: string; texte: string; icone: string }[] = [
	{
		titre: "Un tableau du brouillon à l'offre",
		texte:
			"Toutes vos candidatures sur un seul écran, avec le nombre de jours sans réponse. Déplacez-les à la souris, au clavier ou d'un menu.",
		icone: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v5h-4z",
	},
	{
		titre: "Des offres d'alternance à portée de main",
		texte:
			"Recherche par l'API officielle de La bonne alternance, préremplie depuis votre profil, avec une alerte par e-mail si vous le voulez.",
		icone: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-4-4",
	},
	{
		titre: "Des entreprises où candidater spontanément",
		texte:
			"La Bonne Boîte, de France Travail, repère celles qui devraient recruter dans les 6 mois.",
		icone: "M4 20V6l6-2v16M10 20V9l10 3v8M4 20h16M14 14h2M14 17h2",
	},
	{
		titre: "Des brouillons rédigés avec l'IA",
		texte:
			"Lettre, relance ou réponses à un formulaire, seulement avec votre accord. Ce qui manque est marqué « à compléter », jamais inventé.",
		icone:
			"M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
	},
	{
		titre: "Vos rappels dans votre agenda",
		texte:
			"Abonnez Google Agenda, Apple Calendrier ou Outlook à vos rappels et entretiens, ou exportez-les en .ics.",
		icone: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4",
	},
	{
		titre: "Ce qui obtient des réponses",
		texte:
			"Relance compare vos sources et vos canaux d'envoi, pour savoir où concentrer vos efforts.",
		icone: "M4 20h16M7 16v-5M12 16V6M17 16v-8",
	},
];

const engagements = [
	"Gratuit, sans publicité ni traceur.",
	"Données et fichiers hébergés dans l'Union européenne.",
	"Votre CV n'est jamais généré ni modifié.",
	"L'IA ne reçoit que ce que vous autorisez, et seulement après votre accord.",
	"Export CSV de vos candidatures et suppression complète du compte à tout moment.",
];

const questions: [string, string][] = [
	[
		"Relance envoie-t-elle mes candidatures à ma place ?",
		"Oui, par e-mail, si vous avez l'adresse du recruteur : Relance joint votre CV et les réponses arrivent dans votre boîte. Rien ne part sans que vous ayez relu et validé. Pour une offre qui se remplit sur un site, vous postulez vous-même.",
	],
	[
		"D'où viennent les offres ?",
		"De l'API officielle de La bonne alternance, qui reprend notamment les offres d'alternance de France Travail. Vous pouvez aussi ajouter une offre depuis son lien ou à la main.",
	],
	[
		"Que fait l'IA de mes données ?",
		"Rien sans votre accord. Avant la première utilisation, Relance vous montre exactement ce qui sera envoyé : les champs de profil que vous avez autorisés et la candidature concernée. Vous pouvez retirer cet accord dans les paramètres.",
	],
	[
		"Faut-il un mot de passe ?",
		"Non. Vous recevez un lien par e-mail, valable 15 minutes et utilisable une seule fois.",
	],
	[
		"Combien ça coûte ?",
		"Rien. Relance est gratuite et le reste sans publicité.",
	],
];

// Une page « Aujourd'hui », avec des données d'exemple clairement présentées comme telles.
const exemple: {
	jour: string;
	mois: string;
	titre: string;
	detail: string;
	retard?: boolean;
	fait?: boolean;
}[] = [
	{
		jour: "2",
		mois: "mars",
		titre: "Relancer « Développeur web »",
		detail: "Relance · en retard de 2 jours",
		retard: true,
	},
	{
		jour: "4",
		mois: "mars",
		titre: "Envoyer le dossier d'inscription",
		detail: "Tâche · aujourd'hui",
		fait: true,
	},
	{
		jour: "4",
		mois: "mars",
		titre: "Relancer « Assistant RH »",
		detail: "Relance · aujourd'hui",
	},
	{
		jour: "6",
		mois: "mars",
		titre: "Entretien chez Entreprise d'exemple",
		detail: "Entretien · vendredi à 14 h 30",
	},
];

function Illustration() {
	return (
		<figure className="flex min-w-0 flex-col gap-3">
			<div
				aria-hidden="true"
				className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-[0_24px_48px_-24px_rgb(23_29_55/0.35)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none"
			>
				<div className="grid grid-cols-[3.75rem_1fr]">
					<span className={`border-r-2 ${margeRouge}`} />
					<span className="px-4 pt-5 pb-3 font-titre text-xl font-bold">
						Aujourd'hui
					</span>
				</div>
				{exemple.map((e) => (
					<div
						key={e.titre}
						className="grid grid-cols-[3.75rem_1fr] border-t border-zinc-100 dark:border-zinc-800"
					>
						<span
							className={`flex flex-col items-end gap-1 border-r-2 py-3 pr-3 leading-none ${margeRouge} ${e.retard ? "text-marge dark:text-marge-clair" : ""}`}
						>
							<span className="font-titre text-xl leading-none font-bold">
								{e.jour}
							</span>
							<span className="text-xs">{e.mois}</span>
						</span>
						<span className="flex items-start gap-3 px-3 py-3">
							<span
								className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 text-xs font-bold ${e.fait ? "border-accent-700 bg-accent-700 text-white dark:border-accent-300 dark:bg-accent-300 dark:text-zinc-950" : "border-zinc-400 dark:border-zinc-600"}`}
							>
								{e.fait && "✓"}
							</span>
							<span className="flex min-w-0 flex-col">
								<span
									className={`font-medium ${e.fait ? `line-through ${discret}` : ""}`}
								>
									{e.titre}
								</span>
								<span
									className={`text-sm ${e.retard ? "text-marge dark:text-marge-clair" : discret}`}
								>
									{e.detail}
								</span>
							</span>
						</span>
					</div>
				))}
				<div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-sm dark:border-zinc-800 dark:bg-zinc-950/40">
					<span className="font-medium">Chargé de communication</span>
					<Badge ton="erreur" icone="aucune" taille="sm">
						22 j sans réponse
					</Badge>
				</div>
			</div>
			<figcaption className={`text-xs ${discret}`}>
				Illustration avec des données d'exemple.
			</figcaption>
		</figure>
	);
}

export function Accueil() {
	useTitre();
	const session = authClient.useSession();
	const [params] = useSearchParams();
	const sante = useQuery({
		queryKey: ["health"],
		queryFn: async () => {
			const res = await fetch("/api/health");
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return res.json();
		},
	});
	if (session.data) return <Navigate to="/tableau" replace />;
	const etat = sante.isPending
		? "vérification…"
		: sante.isSuccess
			? "opérationnel"
			: "indisponible";

	return (
		<div>
			<header className="sticky top-0 z-30 border-b border-zinc-200 bg-zinc-50/95 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
				<nav
					aria-label="Navigation de la page d'accueil"
					className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 sm:px-6"
				>
					<Link
						to="/"
						className="flex items-center gap-2 font-titre font-bold tracking-tight"
					>
						<img
							src="/icone.svg"
							alt=""
							className="size-8 rounded-lg ring-1 ring-zinc-950/10 dark:ring-white/20"
						/>
						Relance
					</Link>
					<ul
						className={`ml-4 hidden gap-6 text-sm font-medium md:flex ${discret}`}
					>
						{[
							["#fonctionnement", "Fonctionnement"],
							["#fonctionnalites", "Fonctionnalités"],
							["#engagements", "Confidentialité"],
							["#questions", "Questions"],
						].map(([vers, libelle]) => (
							<li key={vers}>
								<a
									href={vers}
									className="hover:text-zinc-950 dark:hover:text-white"
								>
									{libelle}
								</a>
							</li>
						))}
					</ul>
					<div className="ml-auto flex items-center gap-3">
						<InterrupteurTheme />
						<Link to="/connexion" className={`${boutonSecondaire} min-h-10`}>
							Se connecter
						</Link>
					</div>
				</nav>
			</header>

			<main>
				<section className="reglure border-b border-zinc-200 dark:border-zinc-800">
					<div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:py-24">
						<div className="flex flex-col items-start gap-6">
							{params.has("compte") && (
								<p role="status" className={succes}>
									Votre compte et toutes vos données ont été supprimés.
								</p>
							)}
							<h1 className="text-[2.6rem] leading-[1.05] sm:text-6xl">
								Ne laissez plus une candidature sans réponse.
							</h1>
							<p className="max-w-xl text-lg text-zinc-700 dark:text-white/75">
								Relance suit vos candidatures d'alternance de l'offre à la
								réponse, compte les jours de silence et vous prévient quand il
								est temps de relancer.
							</p>
							<div className="flex flex-wrap items-center gap-4">
								<Link
									to="/connexion"
									className={`${bouton} bouton-reflet min-h-12 px-6 text-base`}
								>
									Commencer gratuitement
								</Link>
								<a
									href="#fonctionnement"
									className={`${boutonSecondaire} min-h-12 px-5 text-base`}
								>
									Voir comment ça marche
								</a>
							</div>
							<p className={`text-sm ${discret}`}>
								Gratuit, sans mot de passe, données hébergées dans l'Union
								européenne.
							</p>
						</div>
						<Illustration />
					</div>
				</section>

				<div className="mx-auto flex max-w-6xl flex-col gap-20 px-4 py-16 sm:px-6 lg:gap-28 lg:py-24">
					<section
						id="fonctionnement"
						aria-labelledby="titre-fonctionnement"
						className="flex scroll-mt-24 flex-col gap-8"
					>
						<h2 id="titre-fonctionnement" className={titreSection}>
							Ce qui se passe après l'envoi
						</h2>
						<ol className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
							{suivi.map(([quand, titre, texte]) => (
								<li
									key={quand}
									className="grid grid-cols-[5.5rem_1fr] border-t border-zinc-100 first:border-t-0 sm:grid-cols-[9rem_1fr] dark:border-zinc-800"
								>
									<span
										className={`border-r-2 py-6 pr-3 text-right font-titre font-bold sm:pr-5 sm:text-2xl ${margeRouge}`}
									>
										{quand}
									</span>
									<div className="flex flex-col gap-1 px-4 py-6 sm:px-6">
										<h3 className="text-lg font-semibold">{titre}</h3>
										<p className={`max-w-2xl ${discret}`}>{texte}</p>
									</div>
								</li>
							))}
						</ol>
					</section>

					<section
						id="fonctionnalites"
						aria-labelledby="titre-fonctionnalites"
						className="flex scroll-mt-24 flex-col gap-8"
					>
						<h2 id="titre-fonctionnalites" className={titreSection}>
							Tout ce qu'il faut pour votre recherche, rien de plus
						</h2>
						<ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
							{fonctionnalites.map((f) => (
								<li
									key={f.titre}
									className="flex flex-col gap-2 border-t-2 border-zinc-900 pt-4 dark:border-zinc-600"
								>
									<span className="text-accent-700 dark:text-accent-300">
										<Icone d={f.icone} taille="size-6" />
									</span>
									<h3 className="text-lg font-semibold">{f.titre}</h3>
									<p className={discret}>{f.texte}</p>
								</li>
							))}
						</ul>
					</section>

					<section
						id="engagements"
						aria-labelledby="titre-engagements"
						className="grid scroll-mt-24 gap-8 rounded-2xl bg-zinc-900 p-6 text-white sm:p-10 md:grid-cols-2 lg:p-14 dark:border dark:border-zinc-800"
					>
						<div className="flex flex-col items-start gap-4">
							<h2 id="titre-engagements" className={titreSection}>
								Vos données restent les vôtres
							</h2>
							<p className="text-white/75">
								Relance est un projet indépendant. Le détail de ce qui est
								collecté et de qui le reçoit est dans la{" "}
								<Link
									to="/confidentialite"
									className="font-medium text-white underline decoration-white/40 hover:decoration-white"
								>
									politique de confidentialité
								</Link>
								.
							</p>
						</div>
						<ul className="flex flex-col gap-3">
							{engagements.map((e) => (
								<li key={e} className="flex gap-3">
									<span
										aria-hidden="true"
										className="font-bold text-accent-300"
									>
										✓
									</span>
									<span>{e}</span>
								</li>
							))}
						</ul>
					</section>

					<section
						id="questions"
						aria-labelledby="titre-questions"
						className="grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_1.8fr] lg:gap-12"
					>
						<h2 id="titre-questions" className={titreSection}>
							Les réponses avant de commencer
						</h2>
						<div className="divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
							{questions.map(([q, r]) => (
								<details key={q} className="group py-4">
									<summary className="flex list-none items-center justify-between gap-4 text-lg font-medium">
										{q}
										<span
											aria-hidden="true"
											className={`text-2xl leading-none transition-transform group-open:rotate-45 ${discret}`}
										>
											+
										</span>
									</summary>
									<p className={`mt-3 max-w-2xl ${discret}`}>{r}</p>
								</details>
							))}
						</div>
					</section>
				</div>

				<section className="reglure border-t border-zinc-200 dark:border-zinc-800">
					<div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4 py-14 sm:px-6 lg:py-20">
						<div className="flex max-w-xl flex-col gap-3">
							<h2 className={titreSection}>
								Votre prochaine relance commence ici.
							</h2>
							<p className="text-zinc-700 dark:text-white/75">
								Votre adresse e-mail suffit : vous recevez un lien de connexion.
								Vous avez déjà un tableur ? Importez-le en CSV.
							</p>
						</div>
						<Link
							to="/connexion"
							className={`${bouton} bouton-reflet min-h-12 self-center px-6 text-base`}
						>
							Commencer gratuitement
						</Link>
					</div>
				</section>
			</main>

			<div className="border-t border-zinc-200 dark:border-zinc-800">
				<div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 sm:px-6">
					<Pied />
					<p role="status" className={`text-sm ${discret}`}>
						État du service : {etat}
					</p>
				</div>
			</div>
		</div>
	);
}

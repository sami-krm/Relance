import { useState } from "react";
import { Link } from "react-router";
import {
	ajouterJours,
	type Candidature,
	type Entreprise,
	libellesStatut,
	type Rappel,
} from "../shared/schemas";
import { type Etapes, parOrigine, statistiques } from "../shared/statistiques";
import { useRessource } from "./api";
import { Agenda, SansReponse } from "./rappels";
import {
	alerte,
	boutonSecondaire,
	Chargement,
	carte,
	discret,
	EnTete,
	EtatVide,
	lien,
	pastilleStatut,
} from "./ui";

const aujourdhui = () => new Date().toLocaleDateString("sv-SE");

function Demarrage() {
	const etapes: [string, string, string][] = [
		[
			"/profil",
			"Compléter votre profil",
			"Formation, rythme d'alternance et métiers recherchés : ils préremplissent la recherche d'offres.",
		],
		[
			"/documents",
			"Importer votre CV",
			"En PDF ou DOCX. Relance le garde tel quel et ne le modifie jamais.",
		],
		[
			"/recherche",
			"Trouver des offres",
			"Recherchez des offres d'alternance ou ajoutez-en une depuis son lien.",
		],
		[
			"/candidatures/nouvelle",
			"Créer votre première candidature",
			"Depuis une offre ou en candidature spontanée, puis suivez-la jusqu'à la réponse.",
		],
	];
	return (
		<>
			<EnTete
				titre="Bienvenue sur Relance"
				description="Vous n'avez encore aucune candidature. Quatre étapes pour démarrer :"
			/>
			<ol className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
				{etapes.map(([vers, titre, texte], i) => (
					<li
						key={vers}
						className="border-t border-zinc-100 first:border-t-0 dark:border-zinc-800"
					>
						<Link
							to={vers}
							className="group grid grid-cols-[3.75rem_minmax(0,1fr)] transition-colors hover:bg-accent-50 dark:hover:bg-zinc-800/60"
						>
							<span
								aria-hidden="true"
								className="border-r-2 border-marge/40 py-4 pr-3 text-right font-titre text-2xl leading-none font-bold dark:border-marge-clair/40"
							>
								{i + 1}
							</span>
							<span className="flex flex-col gap-0.5 px-4 py-4">
								<span className="font-semibold group-hover:underline">
									{titre}
								</span>
								<span className={`text-sm ${discret}`}>{texte}</span>
							</span>
						</Link>
					</li>
				))}
			</ol>
			<p className={`text-sm ${discret}`}>
				Dès qu'une candidature passe à « Envoyée », Relance vous propose une
				relance une semaine plus tard.
			</p>
		</>
	);
}

// En dessous de 5 envois, un pourcentage ne veut rien dire : on montre seulement les nombres.
const part = (n: number, total: number) =>
	total >= 5 ? `${n} (${Math.round((100 * n) / total)} %)` : String(n);

function Analyse({ candidatures }: { candidatures: Candidature[] }) {
	const etapes = useRessource<Etapes>("/candidatures/etapes").liste;
	if (!etapes.data || candidatures.every((c) => c.statut === "brouillon"))
		return null;
	return (
		<section aria-labelledby="titre-analyse" className={carte}>
			<h2 id="titre-analyse">Ce qui obtient des réponses</h2>
			<p className={`text-sm ${discret}`}>
				Un refus compte comme une réponse. Les pourcentages apparaissent à
				partir de 5 envois ; avec peu de candidatures, ils restent fragiles.
			</p>
			<div className="grid gap-6 lg:grid-cols-2">
				{(["source", "canal"] as const).map((cle) => (
					<table key={cle} className="w-full self-start text-sm">
						<caption className="pb-1 text-left font-medium">
							{cle === "source" ? "Par source" : "Par canal"}
						</caption>
						<thead>
							<tr className={discret}>
								<th scope="col" className="py-1 text-left font-medium">
									{cle === "source" ? "Source" : "Canal"}
								</th>
								<th scope="col" className="py-1 pl-3 text-right font-medium">
									Envois
								</th>
								<th scope="col" className="py-1 pl-3 text-right font-medium">
									Réponses
								</th>
								<th scope="col" className="py-1 pl-3 text-right font-medium">
									Entretiens
								</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
							{parOrigine(candidatures, etapes.data, cle).map((g) => (
								<tr key={g.nom} className="tabular-nums">
									<th
										scope="row"
										className="py-1.5 text-left font-normal break-words"
									>
										{g.nom}
									</th>
									<td className="py-1.5 pl-3 text-right">{g.envoyees}</td>
									<td className="py-1.5 pl-3 text-right">
										{part(g.reponses, g.envoyees)}
									</td>
									<td className="py-1.5 pl-3 text-right">
										{part(g.entretiens, g.envoyees)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				))}
			</div>
		</section>
	);
}

export function PageTableau() {
	const candidatures = useRessource<Candidature>("/candidatures").liste;
	const rappels = useRessource<Rappel>("/rappels").liste;
	const entreprises = useRessource<Entreprise>("/entreprises").liste.data;
	const [erreur, setErreur] = useState("");
	if (candidatures.isError || rappels.isError)
		return (
			<p role="alert" className={alerte}>
				Impossible de charger votre journée. Rechargez la page.
			</p>
		);
	if (!candidatures.data || !rappels.data) return <Chargement />;
	if (candidatures.data.length === 0) return <Demarrage />;

	const auj = aujourdhui();
	const semaine = ajouterJours(auj, 7);
	const s = statistiques(candidatures.data, rappels.data, auj);
	const aFaire = rappels.data.filter((r) => r.statut === "a_faire");
	const groupes: [string, Rappel[]][] = [
		["En retard", aFaire.filter((r) => r.date < auj)],
		["À faire aujourd'hui", aFaire.filter((r) => r.date === auj)],
		// Les 7 prochains jours ; un entretien se prépare, il apparaît même s'il est plus loin.
		[
			"À venir",
			aFaire.filter(
				(r) => r.date > auj && (r.date <= semaine || r.type === "entretien"),
			),
		],
	];
	const brouillons = candidatures.data.filter((c) => c.statut === "brouillon");
	const presents = s.parStatut.filter((p) => p.nombre > 0);
	const max = Math.max(...presents.map((p) => p.nombre));
	const chiffres: [string, string | number][] = [
		["Taux de réponse", s.tauxReponse === null ? "—" : `${s.tauxReponse} %`],
		["Envoyées cette semaine", s.envoyeesSemaine],
		["Envoyées ce mois-ci", s.envoyeesMois],
	];

	return (
		<>
			<EnTete
				titre="Aujourd'hui"
				description={
					<span className="block first-letter:uppercase">
						{new Date().toLocaleDateString("fr-FR", {
							weekday: "long",
							day: "numeric",
							month: "long",
						})}
					</span>
				}
			/>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}

			<div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem] xl:items-start xl:gap-6">
				<div className="flex min-w-0 flex-col gap-4">
					{groupes.every(([, liste]) => liste.length === 0) ? (
						<EtatVide
							titre="Rien à relancer cette semaine"
							action={
								<Link to="/recherche" className={boutonSecondaire}>
									Rechercher des offres
								</Link>
							}
						>
							Aucun rappel ni entretien dans les 7 prochains jours : un bon
							moment pour trouver de nouvelles offres.
						</EtatVide>
					) : (
						<Agenda
							groupes={groupes}
							candidatures={candidatures.data}
							onErreur={setErreur}
							bref
						/>
					)}

					<SansReponse onErreur={setErreur} />

					{brouillons.length > 0 && (
						<section aria-labelledby="titre-brouillons" className={carte}>
							<h2 id="titre-brouillons">À envoyer</h2>
							<ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
								{brouillons.slice(0, 3).map((c) => (
									<li
										key={c.id}
										className="flex flex-wrap items-center gap-3 py-3"
									>
										<span className="flex min-w-0 grow basis-48 flex-col">
											<span className="font-medium">{c.poste}</span>
											<span className={`text-sm ${discret}`}>
												{entreprises?.find((e) => e.id === c.entrepriseId)?.nom}
											</span>
										</span>
										<Link
											to={`/candidatures/${c.id}`}
											className={boutonSecondaire}
										>
											Préparer l'envoi
											<span className="sr-only"> : {c.poste}</span>
										</Link>
									</li>
								))}
							</ul>
							{brouillons.length > 3 && (
								<Link
									to="/candidatures?vue=liste&statut=brouillon"
									className={`text-sm ${lien}`}
								>
									Voir les {brouillons.length} brouillons
								</Link>
							)}
						</section>
					)}
				</div>

				<section aria-labelledby="titre-statuts" className={`${carte} gap-4`}>
					<h2 id="titre-statuts">Où vous en êtes</h2>
					<ul className="flex flex-col gap-1 text-sm">
						{presents.map(({ statut, nombre }) => (
							<li key={statut}>
								<Link
									to={`/candidatures?vue=liste&statut=${statut}`}
									className="group -mx-2 grid grid-cols-[7rem_1fr_1.5rem] items-center gap-2 rounded-lg px-2 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
								>
									<span className="group-hover:underline">
										{libellesStatut[statut]}
									</span>
									<span
										aria-hidden="true"
										className={`h-2 rounded-full ${pastilleStatut[statut]}`}
										style={{ width: `${(100 * nombre) / max}%` }}
									/>
									<span className="text-right font-semibold tabular-nums">
										{nombre}
									</span>
								</Link>
							</li>
						))}
					</ul>
					<dl className="flex flex-col gap-2 border-t border-zinc-200 pt-4 text-sm dark:border-zinc-800">
						{chiffres.map(([libelle, valeur]) => (
							<div
								key={libelle}
								className="flex items-baseline justify-between gap-3"
							>
								<dt className={discret}>{libelle}</dt>
								<dd className="font-titre text-lg font-bold tabular-nums">
									{valeur}
								</dd>
							</div>
						))}
					</dl>
				</section>
			</div>

			<Analyse candidatures={candidatures.data} />
		</>
	);
}

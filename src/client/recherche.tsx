import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { Link } from "react-router";
import {
	ALERTES_MAX,
	type Entreprise,
	memeOffre,
	normaliser,
	type Offre,
	type OffreLue,
	type OffreTrouvee,
	type Profil,
	type RechercheEnregistree,
	type ResultatEntreprises,
	type ResultatRecherche,
	SOURCE_LIEN,
} from "../shared/schemas";
import { api, json, useRessource } from "./api";
import { EstimationCorrespondance } from "./correspondance";
import {
	alerte,
	Badge,
	bouton,
	boutonSecondaire,
	Chargement,
	carte,
	champ,
	discret,
	EnTete,
	IconeChamp,
	lien,
} from "./ui";

type Criteres = {
	motsCles: string;
	ville: string;
	distance: string;
	debut: string;
};

const dateFr = (iso: string) =>
	iso ? new Date(`${iso}T00:00`).toLocaleDateString("fr-FR") : "";

export function PageRecherche() {
	const profil = useQuery({
		queryKey: ["profil"],
		queryFn: () => api<Profil>("/profil"),
	});
	if (profil.isError)
		return <p className={alerte}>Impossible de charger votre profil.</p>;
	if (!profil.data) return <Chargement gabarit="formulaire" />;
	const p = profil.data.valeurs;
	return (
		<Recherche
			initial={{
				motsCles: p.metiers || p.motsCles || "",
				ville: p.localisation || p.ville || "",
				distance: p.distanceMax || "30",
				debut: p.dateDebut || "",
			}}
		/>
	);
}

function Recherche({ initial }: { initial: Criteres }) {
	const id = useId();
	const [saisie, setSaisie] = useState(initial);
	const [criteres, setCriteres] = useState<Criteres>();
	// Deux façons de chercher : des offres publiées, ou des entreprises qui recrutent (candidature spontanée).
	const [mode, setMode] = useState<"offres" | "entreprises">("offres");
	const parametres = () =>
		new URLSearchParams({
			motsCles: criteres?.motsCles ?? "",
			ville: criteres?.ville ?? "",
			distance: criteres?.distance || "30",
		});
	const entreprises = useQuery({
		queryKey: ["recherche-entreprises", criteres],
		enabled: !!criteres && mode === "entreprises",
		staleTime: 10 * 60 * 1000,
		retry: false,
		queryFn: () =>
			api<ResultatEntreprises>(`/recherche/entreprises?${parametres()}`),
	});
	const resultat = useQuery({
		queryKey: ["recherche", criteres],
		enabled: !!criteres && mode === "offres",
		// Les sources limitent leurs appels : on ne relance pas une recherche déjà faite.
		staleTime: 10 * 60 * 1000,
		retry: false,
		queryFn: () =>
			api<ResultatRecherche>(
				`/recherche?${new URLSearchParams({
					motsCles: criteres?.motsCles ?? "",
					ville: criteres?.ville ?? "",
					distance: criteres?.distance || "30",
				})}`,
			),
	});

	function chercher(e: FormEvent) {
		e.preventDefault();
		setCriteres({ ...saisie });
	}

	const modifier =
		(cle: keyof Criteres) => (e: React.ChangeEvent<HTMLInputElement>) =>
			setSaisie({ ...saisie, [cle]: e.target.value });

	function relancer(r: RechercheEnregistree) {
		const c = { ...r, distance: String(r.distance) };
		setSaisie(c);
		setCriteres(c);
	}

	return (
		<>
			<EnTete
				titre="Rechercher des offres"
				description={
					<>
						Offres d'alternance (apprentissage ou professionnalisation). Les
						champs sont préremplis depuis votre{" "}
						<Link to="/profil" className={lien}>
							profil
						</Link>
						.
					</>
				}
			/>
			<fieldset className="flex self-start rounded-full border border-zinc-950/10 bg-white p-1 dark:border-white/10 dark:bg-white/[0.03]">
				<legend className="sr-only">Que cherchez-vous ?</legend>
				{(
					[
						["offres", "Offres publiées"],
						["entreprises", "Entreprises qui recrutent"],
					] as const
				).map(([v, libelle]) => (
					<button
						key={v}
						type="button"
						aria-pressed={mode === v}
						onClick={() => setMode(v)}
						className={`rounded-full px-4 py-1 text-sm font-medium transition-colors ${
							mode === v
								? "bg-zinc-950 text-white dark:bg-white dark:text-black"
								: "text-zinc-600 hover:text-zinc-950 dark:text-white/60 dark:hover:text-white"
						}`}
					>
						{libelle}
					</button>
				))}
			</fieldset>
			{mode === "entreprises" && (
				<p className={`text-sm ${discret}`}>
					La Bonne Boîte (France Travail) repère les entreprises qui devraient
					recruter dans les 6 mois : idéal pour une candidature spontanée.
				</p>
			)}
			<Enregistrees onRelancer={relancer} />
			<form onSubmit={chercher} className="flex flex-col gap-3">
				<div className="flex flex-col gap-1">
					<label htmlFor={`${id}-mots`} className="font-medium">
						Métier ou mots-clés
					</label>
					<input
						id={`${id}-mots`}
						className={champ}
						value={saisie.motsCles}
						onChange={modifier("motsCles")}
						maxLength={200}
						placeholder="Par exemple : développeur web"
					/>
				</div>
				<div className="flex flex-wrap gap-3">
					<div className="flex flex-col gap-1">
						<label htmlFor={`${id}-ville`} className="font-medium">
							Ville
						</label>
						<input
							id={`${id}-ville`}
							className={champ}
							value={saisie.ville}
							onChange={modifier("ville")}
							maxLength={100}
						/>
					</div>
					<div className="flex flex-col gap-1">
						<label htmlFor={`${id}-distance`} className="font-medium">
							Distance (km)
						</label>
						<input
							id={`${id}-distance`}
							type="number"
							min={0}
							max={200}
							className={`${champ} w-28`}
							value={saisie.distance}
							onChange={modifier("distance")}
						/>
					</div>
					<div className="flex flex-col gap-1">
						<label htmlFor={`${id}-debut`} className="font-medium">
							Début du contrat à partir du
						</label>
						<input
							id={`${id}-debut`}
							type="date"
							className={champ}
							value={saisie.debut}
							onChange={modifier("debut")}
						/>
					</div>
				</div>
				<button
					type="submit"
					className={bouton}
					disabled={
						(mode === "offres"
							? resultat.isFetching
							: entreprises.isFetching) ||
						(!saisie.motsCles.trim() && !saisie.ville.trim())
					}
				>
					{(mode === "offres" ? resultat.isFetching : entreprises.isFetching)
						? "Recherche…"
						: "Rechercher"}
				</button>
			</form>

			{resultat.isError && (
				<p role="alert" className={alerte}>
					{resultat.error.message}
				</p>
			)}
			{mode === "offres" && resultat.data && criteres && (
				<>
					<Enregistrer key={JSON.stringify(criteres)} criteres={criteres} />
					<Resultats resultat={resultat.data} debut={criteres.debut} />
				</>
			)}
			{mode === "entreprises" && entreprises.isError && (
				<p role="alert" className={alerte}>
					{entreprises.error.message}
				</p>
			)}
			{mode === "entreprises" && entreprises.data && (
				<ResultatsEntreprises resultat={entreprises.data} />
			)}
			<AjoutParLien />
			<Sources />
		</>
	);
}

function Enregistrees({
	onRelancer,
}: {
	onRelancer: (r: RechercheEnregistree) => void;
}) {
	const recherches = useRessource<RechercheEnregistree>("/recherches");
	const qc = useQueryClient();
	const alertes = useQuery({
		queryKey: ["/recherche/alertes"],
		queryFn: () => api<string[]>("/recherche/alertes"),
	});
	const [erreur, setErreur] = useState("");
	const liste = recherches.liste.data ?? [];
	if (!liste.length) return null;

	async function basculer(id: string, active: boolean) {
		setErreur("");
		try {
			await api(`/recherche/alertes/${id}`, {
				method: active ? "DELETE" : "PUT",
			});
		} catch (e) {
			setErreur((e as Error).message);
		}
		await qc.invalidateQueries({ queryKey: ["/recherche/alertes"] });
	}
	return (
		<section className="flex flex-col gap-2">
			<h2 className="text-lg font-semibold">Mes recherches enregistrées</h2>
			<p className={`text-sm ${discret}`}>
				Avec une alerte, Relance refait la recherche une fois par jour et vous
				écrit seulement s'il y a de nouvelles offres. {ALERTES_MAX} alertes au
				plus.
			</p>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			<ul className="flex flex-col gap-2">
				{liste.map((r) => (
					<li key={r.id} className="flex flex-wrap items-center gap-2">
						<button
							type="button"
							className={boutonSecondaire}
							onClick={() => onRelancer(r)}
						>
							{r.nom}
						</button>
						<span className={`text-sm ${discret}`}>
							{[r.motsCles, r.ville && `${r.ville}, ${r.distance} km`]
								.filter(Boolean)
								.join(" · ")}
						</span>
						{alertes.data && (
							<label className="flex items-center gap-1.5 text-sm">
								<input
									type="checkbox"
									checked={alertes.data.includes(r.id)}
									onChange={() => basculer(r.id, alertes.data.includes(r.id))}
								/>
								Alerte par e-mail
								<span className="sr-only"> pour {r.nom}</span>
							</label>
						)}
						<button
							type="button"
							className="text-sm underline"
							aria-label={`Supprimer la recherche ${r.nom}`}
							onClick={() =>
								recherches
									.supprimer(r.id)
									.catch((e) => setErreur((e as Error).message))
							}
						>
							Supprimer
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}

function Enregistrer({ criteres }: { criteres: Criteres }) {
	const id = useId();
	const recherches = useRessource<RechercheEnregistree>("/recherches");
	const nomParDefaut = [criteres.motsCles, criteres.ville]
		.filter(Boolean)
		.join(" · ")
		.slice(0, 100);
	const [nom, setNom] = useState(nomParDefaut);
	const [etat, setEtat] = useState<"" | "enCours" | "fait">("");
	const [erreur, setErreur] = useState("");

	async function enregistrer(e: FormEvent) {
		e.preventDefault();
		setEtat("enCours");
		setErreur("");
		try {
			await recherches.creer({
				nom,
				motsCles: criteres.motsCles,
				ville: criteres.ville,
				distance: Number(criteres.distance) || 30,
				debut: criteres.debut,
			});
			setEtat("fait");
		} catch (err) {
			setErreur((err as Error).message);
			setEtat("");
		}
	}

	if (etat === "fait")
		return <p className={`text-sm ${discret}`}>Recherche enregistrée.</p>;
	return (
		<form onSubmit={enregistrer} className="flex flex-wrap items-end gap-2">
			<div className="flex flex-col gap-1">
				<label htmlFor={`${id}-nom`} className="text-sm font-medium">
					Nom de la recherche
				</label>
				<input
					id={`${id}-nom`}
					className={champ}
					value={nom}
					onChange={(e) => setNom(e.target.value)}
					required
					maxLength={100}
				/>
			</div>
			<button
				type="submit"
				className={boutonSecondaire}
				disabled={etat === "enCours"}
			>
				Enregistrer cette recherche
			</button>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
		</form>
	);
}

function Resultats({
	resultat,
	debut,
}: {
	resultat: ResultatRecherche;
	debut: string;
}) {
	const offres = useRessource<Offre>("/offres").liste.data ?? [];
	const entreprises = useRessource<Entreprise>("/entreprises").liste.data ?? [];
	const mesOffres = offres.map((o) => ({
		...o,
		idSource: o.sourceId,
		entreprise: entreprises.find((e) => e.id === o.entrepriseId)?.nom ?? "",
	}));
	// Une offre sans date de début connue reste affichée : la source ne la donne pas toujours.
	const visibles = resultat.offres.filter(
		(o) => !debut || !o.dateDebut || o.dateDebut >= debut,
	);

	return (
		<section aria-live="polite" className="flex flex-col gap-3">
			{resultat.metiers.length > 0 && (
				<p className={discret}>
					Métiers recherchés : {resultat.metiers.join(", ")}.
				</p>
			)}
			{resultat.avertissement && (
				<p className={alerte}>{resultat.avertissement}</p>
			)}
			{resultat.sources
				.filter((s) => !s.ok)
				.map((s) => (
					<p key={s.nom} className={alerte}>
						{s.nom} : {s.message}
					</p>
				))}
			<h2 className="text-lg font-semibold">
				{visibles.length} offre{visibles.length > 1 ? "s" : ""}
			</h2>
			<ul className="flex flex-col gap-2">
				{visibles.map((o) => (
					<CarteOffre
						key={`${o.source}-${o.idSource}`}
						offre={o}
						dejaAjoutee={mesOffres.some((m) => memeOffre(m, o))}
					/>
				))}
			</ul>
		</section>
	);
}

function CarteOffre({
	offre: o,
	dejaAjoutee,
}: {
	offre: OffreTrouvee;
	dejaAjoutee: boolean;
}) {
	const qc = useQueryClient();
	const [enCours, setEnCours] = useState(false);
	const [erreur, setErreur] = useState("");

	async function ajouter() {
		setEnCours(true);
		setErreur("");
		try {
			await api("/recherche/offres", json("POST", o));
		} catch (e) {
			setErreur((e as Error).message);
		} finally {
			// Recharge « Mes offres » et les entreprises : la carte passe à « déjà ajoutée ».
			await qc.invalidateQueries({ queryKey: ["/offres"] });
			await qc.invalidateQueries({ queryKey: ["/entreprises"] });
			setEnCours(false);
		}
	}

	return (
		<li className={carte}>
			<span className="font-medium">{o.intitule}</span>
			<span className={`text-sm ${discret}`}>
				{[
					o.entreprise,
					o.lieu,
					o.datePublication && `publiée le ${dateFr(o.datePublication)}`,
					o.dateDebut && `début le ${dateFr(o.dateDebut)}`,
					`source : ${o.source}`,
				]
					.filter(Boolean)
					.join(" · ")}
			</span>
			{o.lien && (
				<a
					href={o.lien}
					target="_blank"
					rel="noreferrer"
					className="underline break-all"
				>
					Voir l'offre sur le site d'origine
				</a>
			)}
			<EstimationCorrespondance offre={{ ...o, contrat: "Alternance" }} />
			{o.description && (
				<details>
					<summary className="cursor-pointer text-sm">Description</summary>
					<p className="mt-2 whitespace-pre-line">{o.description}</p>
				</details>
			)}
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			{dejaAjoutee ? (
				<p className="text-sm">
					Déjà dans{" "}
					<Link
						to="/offres"
						className="font-medium text-accent-700 underline decoration-accent-300 hover:decoration-current dark:text-accent-300 dark:decoration-accent-700"
					>
						vos offres
					</Link>
					.
				</p>
			) : (
				<button
					type="button"
					className={`${boutonSecondaire} self-start`}
					onClick={ajouter}
					disabled={enCours}
				>
					{enCours ? "Ajout…" : "Ajouter à mes offres"}
				</button>
			)}
		</li>
	);
}

const offreVide: OffreLue = {
	intitule: "",
	entreprise: "",
	lieu: "",
	datePublication: "",
	dateLimite: "",
	description: "",
};
const champsLien: {
	cle: keyof OffreLue;
	libelle: string;
	type?: "date" | "long";
	requis?: boolean;
}[] = [
	{ cle: "intitule", libelle: "Intitulé du poste", requis: true },
	{ cle: "entreprise", libelle: "Entreprise", requis: true },
	{ cle: "lieu", libelle: "Lieu" },
	{ cle: "datePublication", libelle: "Date de publication", type: "date" },
	{ cle: "dateLimite", libelle: "Date limite de candidature", type: "date" },
	{ cle: "description", libelle: "Description", type: "long" },
];

// Ajout d'une offre depuis son lien : la page préremplit ce qu'elle peut, l'utilisateur vérifie et complète.
function AjoutParLien() {
	const id = useId();
	const qc = useQueryClient();
	const [url, setUrl] = useState("");
	const [lue, setLue] = useState<{ url: string; message?: string }>();
	const [champs, setChamps] = useState<OffreLue>(offreVide);
	const [enCours, setEnCours] = useState(false);
	const [erreur, setErreur] = useState("");
	const [ajoutee, setAjoutee] = useState(false);

	async function lire(e: FormEvent) {
		e.preventDefault();
		setEnCours(true);
		setErreur("");
		setAjoutee(false);
		try {
			const r = await api<{ offre: OffreLue | null; message?: string }>(
				"/recherche/lien",
				json("POST", { url }),
			);
			setChamps({ ...offreVide, ...r.offre });
			setLue({ url, message: r.message });
		} catch (err) {
			setErreur((err as Error).message);
		} finally {
			setEnCours(false);
		}
	}

	async function ajouter(e: FormEvent) {
		e.preventDefault();
		if (!lue) return;
		setEnCours(true);
		setErreur("");
		try {
			await api(
				"/recherche/offres",
				json("POST", {
					...champs,
					source: SOURCE_LIEN,
					idSource: lue.url,
					lien: lue.url,
				}),
			);
			setAjoutee(true);
			setLue(undefined);
			setUrl("");
			await qc.invalidateQueries({ queryKey: ["/offres"] });
			await qc.invalidateQueries({ queryKey: ["/entreprises"] });
		} catch (err) {
			setErreur((err as Error).message);
		} finally {
			setEnCours(false);
		}
	}

	return (
		<details
			id="ajout-lien"
			className="rounded-xl border border-dashed border-zinc-300 bg-white/60 p-4 dark:border-zinc-700 dark:bg-zinc-900/40"
		>
			<summary className="cursor-pointer font-semibold">
				Ajouter une offre depuis son lien
			</summary>
			<form onSubmit={lire} className="mt-4 flex flex-wrap items-end gap-2">
				<div className="flex grow flex-col gap-1">
					<label
						htmlFor={`${id}-url`}
						className="inline-flex items-center gap-1.5 font-medium"
					>
						<IconeChamp libelle="Lien de l'offre" />
						Lien de l'offre
					</label>
					<input
						id={`${id}-url`}
						type="url"
						required
						maxLength={2000}
						className={champ}
						value={url}
						onChange={(e) => setUrl(e.target.value)}
						placeholder="https://…"
					/>
				</div>
				<button type="submit" className={boutonSecondaire} disabled={enCours}>
					{enCours && !lue ? "Lecture…" : "Lire la page"}
				</button>
			</form>
			{erreur && (
				<p role="alert" className={`mt-3 ${alerte}`}>
					{erreur}
				</p>
			)}
			{ajoutee && (
				<p className="mt-3 text-sm">
					Offre ajoutée à{" "}
					<Link
						to="/offres"
						className="font-medium text-accent-700 underline decoration-accent-300 hover:decoration-current dark:text-accent-300 dark:decoration-accent-700"
					>
						vos offres
					</Link>
					.
				</p>
			)}
			{lue && (
				<form onSubmit={ajouter} className="mt-4 flex flex-col gap-3">
					<p className={`text-sm ${lue.message ? alerte : discret}`}>
						{lue.message ??
							"Champs préremplis depuis la page : vérifiez-les avant d'ajouter l'offre."}
					</p>
					{champsLien.map((c) => {
						const commun = {
							id: `${id}-${c.cle}`,
							className: champ,
							required: c.requis,
							value: champs[c.cle],
							onChange: (
								e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
							) => setChamps({ ...champs, [c.cle]: e.target.value }),
						};
						return (
							<div key={c.cle} className="flex flex-col gap-1">
								<label
									htmlFor={commun.id}
									className="inline-flex items-center gap-1.5 font-medium"
								>
									<IconeChamp libelle={c.libelle} />
									{c.libelle}
									{c.requis && " (obligatoire)"}
								</label>
								{c.type === "long" ? (
									<textarea rows={5} maxLength={20000} {...commun} />
								) : (
									<input type={c.type ?? "text"} maxLength={200} {...commun} />
								)}
							</div>
						);
					})}
					<button type="submit" className={bouton} disabled={enCours}>
						Ajouter à mes offres
					</button>
				</form>
			)}
		</details>
	);
}

// Entreprises qui recrutent : on peut les ajouter, puis leur écrire une candidature spontanée.
function ResultatsEntreprises({ resultat }: { resultat: ResultatEntreprises }) {
	const mesEntreprises = useRessource<Entreprise>("/entreprises");
	const [erreur, setErreur] = useState("");
	const existante = (nom: string) =>
		mesEntreprises.liste.data?.find(
			(e) => normaliser(e.nom) === normaliser(nom),
		);
	return (
		<section aria-live="polite" className="flex flex-col gap-3">
			{resultat.metiers.length > 0 && (
				<p className={discret}>
					Métiers recherchés : {resultat.metiers.join(", ")}.
				</p>
			)}
			{resultat.message && <p className={alerte}>{resultat.message}</p>}
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			<h2>
				{resultat.entreprises.length} entreprise
				{resultat.entreprises.length > 1 ? "s" : ""}
			</h2>
			<ul className="grid gap-3 sm:grid-cols-2">
				{resultat.entreprises.map((e) => {
					const deja = existante(e.nom);
					return (
						<li key={e.id || e.nom} className={carte}>
							<span className="flex flex-wrap items-center gap-2">
								<span className="font-medium">{e.nom}</span>
								{e.fortPotentiel && (
									<Badge ton="succes" icone="coche" taille="sm">
										Fort potentiel
									</Badge>
								)}
							</span>
							<span className={`text-sm ${discret}`}>
								{[e.ville, e.secteur, e.effectif].filter(Boolean).join(" · ")}
							</span>
							{deja ? (
								<Link
									to={`/candidatures/nouvelle?entreprise=${deja.id}`}
									className={`${boutonSecondaire} self-start`}
								>
									Candidature spontanée
								</Link>
							) : (
								<button
									type="button"
									className={`${boutonSecondaire} self-start`}
									onClick={() =>
										mesEntreprises
											.creer({
												nom: e.nom.slice(0, 200),
												ville: e.ville.slice(0, 200),
												secteur: e.secteur.slice(0, 200),
											})
											.catch((err) => setErreur((err as Error).message))
									}
								>
									Ajouter à mes entreprises
								</button>
							)}
						</li>
					);
				})}
			</ul>
		</section>
	);
}

// Les sources réellement utilisées, sans en promettre d'autres.
function Sources() {
	return (
		<details className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
			<summary className="cursor-pointer font-semibold">
				Sources prises en charge
			</summary>
			<ul className="mt-3 flex list-disc flex-col gap-2 pl-5">
				<li>
					<strong>La bonne alternance</strong> (API officielle de l'État) : les
					offres d'alternance de France Travail et de nombreux sites
					partenaires.
				</li>
				<li>
					<strong>La Bonne Boîte</strong> (API de France Travail) : les
					entreprises qui devraient recruter dans les 6 mois, pour vos
					candidatures spontanées.
				</li>
				<li>
					<strong>ROMEO</strong> (API de France Travail) : reconnaît les métiers
					à partir de vos mots-clés. Seuls vos mots-clés lui sont envoyés.
				</li>
				<li>
					<strong>Découpage administratif</strong> (geo.api.gouv.fr) : situe la
					ville saisie.
				</li>
				<li>
					<strong>Ajout par lien</strong> : Relance lit la page de l'offre et
					reprend les informations que le site publie pour les moteurs de
					recherche. Certains sites (LinkedIn, Indeed…) bloquent cette lecture :
					les champs sont alors à remplir à la main.
				</li>
			</ul>
			<p className={`mt-3 text-sm ${discret}`}>
				L'API « Offres d'emploi » de France Travail n'est pas proposée aux
				nouvelles applications : ses offres d'alternance arrivent par La bonne
				alternance. LinkedIn et Indeed ne sont pas interrogés directement ;
				ajoutez leurs offres depuis leur lien ou à la main.
			</p>
			<p className={`mt-2 text-sm ${discret}`}>
				Chaque matin, les offres ajoutées depuis La bonne alternance sont
				vérifiées auprès d'elle : une offre pourvue, annulée ou expirée est
				marquée « Expirée ». Les offres France Travail qu'elle relaie ne peuvent
				pas être vérifiées ainsi.
			</p>
		</details>
	);
}

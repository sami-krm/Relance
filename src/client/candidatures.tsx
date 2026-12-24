import {
	type CollisionDetection,
	DndContext,
	type DragEndEvent,
	DragOverlay,
	type DragStartEvent,
	type KeyboardCoordinateGetter,
	KeyboardSensor,
	PointerSensor,
	pointerWithin,
	rectIntersection,
	useDraggable,
	useDroppable,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { modelesLettre, remplirModele } from "../shared/modeles";
import {
	type Candidature,
	type Contact,
	canaux,
	type Document,
	type Entreprise,
	type Evenement,
	libellesStatut,
	type Offre,
	type Profil,
	type Statut,
	statuts,
} from "../shared/schemas";
import { api, json, useRessource } from "./api";
import { PreparerEnvoi } from "./envoi";
import { BrouillonsIa } from "./ia";
import { RappelsCandidature, Silence } from "./rappels";
import {
	alerte,
	BadgeStatut,
	bouton,
	boutonSecondaire,
	boutonTexte,
	Chargement,
	carte,
	champ,
	Deroulant,
	dateFr,
	discret,
	EnTete,
	EtatVide,
	IconeChamp,
	lien,
	Onglets,
	pastilleStatut,
	succes,
} from "./ui";

const aujourdhui = () => new Date().toLocaleDateString("sv-SE");

// Ce que l'utilisateur a de plus utile à faire selon le statut.
const prochaineEtape: Record<Statut, string> = {
	brouillon: "envoyez votre candidature en suivant les 3 étapes ci-dessous.",
	envoyee:
		"une relance est proposée une semaine après l'envoi ; notez ici la réponse quand elle arrive.",
	reponse: "répondez au recruteur et notez la suite (entretien, refus…).",
	entretien:
		"préparez l'entretien et ajoutez un rappel à sa date si ce n'est pas fait.",
	offre: "prenez le temps de comparer avant de répondre à l'offre.",
	refusee:
		"candidature close. Vous pouvez la garder pour l'historique ou la supprimer.",
	abandonnee: "candidature close. Changez son statut si vous la reprenez.",
};

function useDonnees() {
	const candidatures = useRessource<Candidature>("/candidatures");
	const entreprises = useRessource<Entreprise>("/entreprises").liste.data;
	const nomEntreprise = (id: string) =>
		entreprises?.find((e) => e.id === id)?.nom ?? "";
	return { candidatures, entreprises, nomEntreprise };
}

const parcours: Statut[] = statuts.filter(
	(s) => s !== "refusee" && s !== "abandonnee",
);
const closes = ["refusee", "abandonnee"] as const;

// Où en est la candidature, et le geste pour la faire avancer.
function Parcours({
	c,
	changer,
}: {
	c: Candidature;
	changer: (id: string, statut: Statut) => void;
}) {
	const rang = parcours.indexOf(c.statut);
	const choisir = (s: Statut) => s !== c.statut && changer(c.id, s);
	return (
		<section aria-label="Avancement" className={`${carte} gap-4`}>
			<ol className="grid grid-cols-5">
				{parcours.map((s, i) => (
					<li key={s} className="relative">
						{i > 0 && (
							<span
								aria-hidden="true"
								className={`absolute top-4 right-1/2 h-0.5 w-full ${i <= rang ? "bg-accent-700 dark:bg-accent-300" : "bg-zinc-200 dark:bg-zinc-700"}`}
							/>
						)}
						<button
							type="button"
							aria-current={i === rang ? "step" : undefined}
							onClick={() => choisir(s)}
							className={`group relative z-10 flex w-full flex-col items-center gap-1.5 rounded-lg pb-1 text-center text-xs leading-tight sm:text-sm ${i === rang ? "font-semibold" : discret}`}
						>
							<span
								aria-hidden="true"
								className={`flex size-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors ${
									i < rang
										? "border-accent-700 bg-accent-700 text-white dark:border-accent-300 dark:bg-accent-300 dark:text-zinc-950"
										: i === rang
											? "border-accent-700 bg-white text-accent-700 ring-4 ring-accent-100 dark:border-accent-300 dark:bg-zinc-900 dark:text-accent-300 dark:ring-accent-900"
											: "border-zinc-300 bg-white group-hover:border-accent-600 dark:border-zinc-600 dark:bg-zinc-900 dark:group-hover:border-accent-300"
								}`}
							>
								{i < rang ? "✓" : i + 1}
							</span>
							{libellesStatut[s]}
						</button>
					</li>
				))}
			</ol>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
				<p className="min-w-0 grow basis-64 text-sm">
					<strong>Prochaine étape : </strong>
					{prochaineEtape[c.statut]}
				</p>
				<span className="flex gap-1 max-sm:-ml-2">
					{closes
						.filter((s) => s !== "refusee" || c.statut !== "brouillon")
						.map((s) => (
							<button
								key={s}
								type="button"
								aria-pressed={c.statut === s}
								onClick={() => choisir(s)}
								className={`${boutonTexte} ${c.statut === s ? "bg-zinc-200 text-zinc-950 dark:bg-zinc-700 dark:text-white" : ""}`}
							>
								{libellesStatut[s]}
							</button>
						))}
				</span>
			</div>
		</section>
	);
}

function Etiquettes({ liste }: { liste: string[] }) {
	if (!liste.length) return null;
	return (
		<span className="flex flex-wrap gap-1">
			{liste.map((e) => (
				<span
					key={e}
					className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
				>
					{e}
				</span>
			))}
		</span>
	);
}

export function PageCandidatures() {
	const { candidatures, entreprises, nomEntreprise } = useDonnees();
	const [params, setParams] = useSearchParams();
	const [erreur, setErreur] = useState("");
	const vue = params.get("vue") === "liste" ? "liste" : "tableau";
	if (candidatures.liste.isError)
		return (
			<p role="alert" className={alerte}>
				Impossible de charger les candidatures. Rechargez la page.
			</p>
		);
	if (!candidatures.liste.data || !entreprises)
		return <Chargement gabarit="colonnes" />;
	const changer = (id: string, statut: Statut) =>
		candidatures.modifier(id, { statut }).catch((e) => setErreur(e.message));

	return (
		<>
			<EnTete
				titre="Candidatures"
				actions={
					<Onglets
						legende="Affichage"
						choix={[
							["tableau", "Tableau"],
							["liste", "Liste"],
						]}
						valeur={vue}
						onChange={(v) => setParams(v === "liste" ? { vue: v } : {})}
					/>
				}
			/>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			{candidatures.liste.data.length === 0 ? (
				<EtatVide
					titre="Aucune candidature pour l'instant"
					action={
						<span className="flex flex-wrap gap-2">
							<Link to="/candidatures/nouvelle" className={bouton}>
								Créer une candidature
							</Link>
							<Link to="/recherche" className={boutonSecondaire}>
								Rechercher des offres
							</Link>
						</span>
					}
				>
					Créez-en une depuis une offre enregistrée ou en candidature spontanée.
					Elle apparaîtra ici, rangée par statut.
				</EtatVide>
			) : vue === "tableau" ? (
				<Kanban
					candidatures={candidatures.liste.data}
					nomEntreprise={nomEntreprise}
					changer={changer}
				/>
			) : (
				<Liste
					candidatures={candidatures.liste.data}
					entreprises={entreprises}
					nomEntreprise={nomEntreprise}
				/>
			)}
		</>
	);
}

// Au clavier, une flèche gauche ou droite passe au statut voisin, même quand sa zone est plus bas.
const sautDeColonne: KeyboardCoordinateGetter = (
	event,
	{ context: { over, droppableRects } },
) => {
	const sens = { ArrowRight: 1, ArrowLeft: -1 }[event.code];
	if (!sens || !over) return undefined;
	const cible = droppableRects.get(
		statuts[statuts.indexOf(over.id as Statut) + sens],
	);
	if (!cible) return undefined;
	event.preventDefault();
	return { x: cible.left + 8, y: cible.top + 8 };
};

// À la souris, c'est la zone sous le pointeur qui compte ; au clavier, celle que la carte recouvre.
const zoneVisee: CollisionDetection = (args) => {
	const sousPointeur = pointerWithin(args);
	return sousPointeur.length ? sousPointeur : rectIntersection(args);
};

function Kanban({
	candidatures,
	nomEntreprise,
	changer,
}: {
	candidatures: Candidature[];
	nomEntreprise: (id: string) => string;
	changer: (id: string, statut: Statut) => void;
}) {
	const capteurs = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
		useSensor(KeyboardSensor, { coordinateGetter: sautDeColonne }),
	);
	const [active, setActive] = useState<Candidature>();
	// Sous la largeur d'un ordinateur, une seule colonne à la fois, choisie par son statut.
	const [choisi, setChoisi] = useState<Statut>("envoyee");
	const groupes = statuts.map((s) => ({
		statut: s,
		cartes: candidatures.filter((c) => c.statut === s),
	}));
	const pleins = groupes.filter((g) => g.cartes.length);
	const montre = (pleins.find((g) => g.statut === choisi) ?? pleins[0]).statut;
	const poste = (id: string | number) =>
		candidatures.find((c) => c.id === id)?.poste ?? "";
	const colonne = (id?: string | number) =>
		id ? libellesStatut[id as Statut] : "";

	const debut = ({ active: a }: DragStartEvent) =>
		setActive(candidatures.find((c) => c.id === a.id));
	const fin = ({ active: a, over }: DragEndEvent) => {
		setActive(undefined);
		const c = candidatures.find((x) => x.id === a.id);
		if (c && over && over.id !== c.statut) changer(c.id, over.id as Statut);
	};

	return (
		<DndContext
			sensors={capteurs}
			collisionDetection={zoneVisee}
			onDragStart={debut}
			onDragEnd={fin}
			onDragCancel={() => setActive(undefined)}
			accessibility={{
				screenReaderInstructions: {
					draggable:
						"Pour déplacer cette candidature, appuyez sur Espace ou Entrée, changez de colonne avec les flèches gauche et droite, puis appuyez de nouveau sur Espace ou Entrée. Échap annule. Le menu « Changer de statut » fait la même chose.",
				},
				announcements: {
					onDragStart: ({ active: a }) =>
						`Candidature « ${poste(a.id)} » saisie.`,
					onDragOver: ({ active: a, over }) =>
						over
							? `« ${poste(a.id)} » au-dessus de la colonne ${colonne(over.id)}.`
							: `« ${poste(a.id)} » hors des colonnes.`,
					onDragEnd: ({ active: a, over }) =>
						over
							? `« ${poste(a.id)} » déposée dans ${colonne(over.id)}.`
							: `« ${poste(a.id)} » reposée à sa place.`,
					onDragCancel: ({ active: a }) =>
						`Déplacement de « ${poste(a.id)} » annulé.`,
				},
			}}
		>
			<fieldset className="flex flex-wrap gap-2 xl:hidden">
				<legend className="sr-only">Statut affiché</legend>
				{pleins.map((g) => (
					<button
						key={g.statut}
						type="button"
						aria-pressed={g.statut === montre}
						onClick={() => setChoisi(g.statut)}
						className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium ${
							g.statut === montre
								? "border-accent-700 bg-accent-50 text-accent-800 dark:border-accent-300 dark:bg-accent-950 dark:text-accent-200"
								: "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
						}`}
					>
						<span
							aria-hidden="true"
							className={`size-2 rounded-full ${pastilleStatut[g.statut]}`}
						/>
						{libellesStatut[g.statut]}
						<span className="tabular-nums">{g.cartes.length}</span>
					</button>
				))}
			</fieldset>
			<div className="grid gap-3 xl:grid-cols-10">
				{groupes.map((g) => (
					<Colonne
						key={g.statut}
						{...g}
						masquee={g.statut !== montre}
						nomEntreprise={nomEntreprise}
						changer={changer}
					/>
				))}
			</div>
			<DragOverlay>
				{active && (
					<div className={`${carteKanban} shadow-lg`}>
						<span className="font-semibold">
							{nomEntreprise(active.entrepriseId)}
						</span>
						<span className={`text-sm ${discret}`}>{active.poste}</span>
					</div>
				)}
			</DragOverlay>
		</DndContext>
	);
}

const carteKanban =
	"relative flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900";

function Colonne({
	statut,
	cartes,
	masquee,
	nomEntreprise,
	changer,
}: {
	statut: Statut;
	cartes: Candidature[];
	masquee: boolean;
	nomEntreprise: (id: string) => string;
	changer: (id: string, statut: Statut) => void;
}) {
	const { setNodeRef, isOver } = useDroppable({ id: statut });
	// Les candidatures closes passent en bas : le haut est pour celles qui avancent.
	const close = statut === "refusee" || statut === "abandonnee";
	return (
		<section
			ref={setNodeRef}
			aria-label={`${libellesStatut[statut]} (${cartes.length})`}
			className={`flex min-w-0 flex-col gap-2 rounded-xl xl:bg-zinc-200/50 xl:p-2 dark:xl:bg-zinc-900/50 ${close ? "xl:col-span-5" : "xl:col-span-2 xl:min-h-72"} ${masquee ? "max-xl:hidden" : ""} ${isOver ? "ring-2 ring-accent-500" : ""}`}
		>
			<h2 className="flex items-center gap-2 px-1.5 pt-1 text-sm max-xl:sr-only">
				<span
					aria-hidden="true"
					className={`size-2 rounded-full ${pastilleStatut[statut]}`}
				/>
				{libellesStatut[statut]}
				<span className={`ml-auto text-xs font-normal tabular-nums ${discret}`}>
					{cartes.length}
				</span>
			</h2>
			<ul
				className={`grid content-start gap-2 max-xl:sm:grid-cols-2 max-xl:lg:grid-cols-3 ${close ? "xl:min-h-10 xl:grid-cols-2" : ""}`}
			>
				{cartes.map((c) => (
					<Carte
						key={c.id}
						c={c}
						nomEntreprise={nomEntreprise}
						changer={changer}
					/>
				))}
			</ul>
		</section>
	);
}

function Carte({
	c,
	nomEntreprise,
	changer,
}: {
	c: Candidature;
	nomEntreprise: (id: string) => string;
	changer: (id: string, statut: Statut) => void;
}) {
	const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
		id: c.id,
	});
	return (
		<li
			ref={setNodeRef}
			className={`${carteKanban} hover:border-accent-400 ${isDragging ? "opacity-40" : ""}`}
		>
			<div className="flex items-start justify-between gap-1">
				{/* Le lien couvre toute la carte ; la poignée et le menu restent au-dessus. */}
				<Link
					to={`/candidatures/${c.id}`}
					className="flex min-w-0 flex-col break-words after:absolute after:inset-0 after:rounded-lg"
				>
					<span className="font-semibold">{nomEntreprise(c.entrepriseId)}</span>
					<span className={`text-sm ${discret}`}>{c.poste}</span>
				</Link>
				<button
					type="button"
					{...listeners}
					{...attributes}
					aria-label={`Déplacer « ${c.poste} »`}
					className={`relative -mt-1 -mr-1 cursor-grab touch-none rounded-md px-1.5 py-1 text-lg leading-none hover:bg-zinc-100 max-xl:hidden dark:hover:bg-zinc-800 ${discret}`}
				>
					⠿
				</button>
			</div>
			<span className="flex empty:hidden">
				<Silence c={c} />
			</span>
			<Etiquettes liste={c.etiquettes} />
			<select
				aria-label={`Changer de statut : ${c.poste}`}
				value=""
				onChange={(e) => changer(c.id, e.target.value as Statut)}
				className={`relative -mb-1 -ml-2 min-h-9 self-start rounded-lg bg-transparent pl-2 text-sm hover:bg-zinc-100 max-sm:min-h-10 dark:hover:bg-zinc-800 ${discret}`}
			>
				<option value="" disabled hidden>
					Déplacer vers…
				</option>
				{statuts
					.filter((s) => s !== c.statut)
					.map((s) => (
						<option key={s} value={s}>
							{libellesStatut[s]}
						</option>
					))}
			</select>
		</li>
	);
}

type CleTri = "poste" | "entreprise" | "statut" | "dateEnvoi";
// Sur téléphone, l'entreprise passe sous le poste et le silence remplace la date.
const masque: Partial<Record<CleTri, string>> = {
	entreprise: "max-sm:hidden",
	dateEnvoi: "max-sm:hidden",
};

function Liste({
	candidatures,
	entreprises,
	nomEntreprise,
}: {
	candidatures: Candidature[];
	entreprises: Entreprise[];
	nomEntreprise: (id: string) => string;
}) {
	const [params] = useSearchParams();
	const [filtre, setFiltre] = useState({
		// La page Aujourd'hui renvoie ici avec un statut déjà choisi.
		statut: params.get("statut") ?? "",
		entreprise: "",
		du: "",
		au: "",
	});
	const [tri, setTri] = useState<{ cle: CleTri; sens: 1 | -1 }>({
		cle: "dateEnvoi",
		sens: -1,
	});
	const valeur = (c: Candidature, cle: CleTri) =>
		cle === "entreprise"
			? nomEntreprise(c.entrepriseId)
			: cle === "statut"
				? String(statuts.indexOf(c.statut)).padStart(2, "0")
				: c[cle];
	const lignes = candidatures
		.filter(
			(c) =>
				(!filtre.statut || c.statut === filtre.statut) &&
				(!filtre.entreprise || c.entrepriseId === filtre.entreprise) &&
				(!filtre.du || (c.dateEnvoi && c.dateEnvoi >= filtre.du)) &&
				(!filtre.au || (c.dateEnvoi && c.dateEnvoi <= filtre.au)),
		)
		.sort(
			(a, b) =>
				valeur(a, tri.cle).localeCompare(valeur(b, tri.cle), "fr") * tri.sens,
		);
	const colonnes: [CleTri, string][] = [
		["poste", "Poste"],
		["entreprise", "Entreprise"],
		["statut", "Statut"],
		["dateEnvoi", "Date d'envoi"],
	];
	const maj =
		(cle: keyof typeof filtre) => (e: { target: { value: string } }) =>
			setFiltre({ ...filtre, [cle]: e.target.value });

	return (
		<>
			<fieldset className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<legend className="sr-only">Filtres</legend>
				<label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
					Statut
					<select
						value={filtre.statut}
						onChange={maj("statut")}
						className={`${champ} font-normal`}
					>
						<option value="">Tous</option>
						{statuts.map((s) => (
							<option key={s} value={s}>
								{libellesStatut[s]}
							</option>
						))}
					</select>
				</label>
				<label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
					Entreprise
					<select
						value={filtre.entreprise}
						onChange={maj("entreprise")}
						className={`${champ} font-normal`}
					>
						<option value="">Toutes</option>
						{entreprises.map((e) => (
							<option key={e.id} value={e.id}>
								{e.nom}
							</option>
						))}
					</select>
				</label>
				<label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
					Envoyée du
					<input
						type="date"
						value={filtre.du}
						onChange={maj("du")}
						className={`${champ} min-w-0 font-normal`}
					/>
				</label>
				<label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
					au
					<input
						type="date"
						value={filtre.au}
						onChange={maj("au")}
						className={`${champ} min-w-0 font-normal`}
					/>
				</label>
			</fieldset>
			<p className={`text-sm ${discret}`} aria-live="polite">
				{lignes.length} candidature{lignes.length > 1 ? "s" : ""}
			</p>
			<div className="relative overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
				<table className="w-full text-left text-sm">
					<thead>
						<tr className="border-b border-zinc-200 dark:border-zinc-800">
							{colonnes.map(([cle, libelle]) => (
								<th
									key={cle}
									className={`px-4 py-2.5 ${masque[cle] ?? ""}`}
									aria-sort={
										tri.cle === cle
											? tri.sens === 1
												? "ascending"
												: "descending"
											: "none"
									}
								>
									<button
										type="button"
										className="min-h-8 font-semibold hover:underline"
										onClick={() =>
											setTri({
												cle,
												sens: tri.cle === cle ? (-tri.sens as 1 | -1) : 1,
											})
										}
									>
										{libelle}
										{tri.cle === cle && (tri.sens === 1 ? " ▲" : " ▼")}
									</button>
								</th>
							))}
							<th className="px-4 py-2.5 font-semibold max-lg:hidden">
								Étiquettes
							</th>
						</tr>
					</thead>
					<tbody>
						{lignes.map((c) => (
							<tr
								key={c.id}
								className="border-b border-zinc-100 last:border-0 dark:border-zinc-800"
							>
								<td className="px-4 py-3">
									<Link to={`/candidatures/${c.id}`} className={lien}>
										{c.poste}
									</Link>
									<span className={`block sm:hidden ${discret}`}>
										{nomEntreprise(c.entrepriseId)}
									</span>
								</td>
								<td className="px-4 py-3 max-sm:hidden">
									{nomEntreprise(c.entrepriseId)}
								</td>
								<td className="px-4 py-3">
									<span className="flex flex-col items-start gap-1.5">
										<BadgeStatut statut={c.statut} />
										<Silence c={c} />
									</span>
								</td>
								<td className="px-4 py-3 tabular-nums max-sm:hidden">
									{dateFr(c.dateEnvoi) || "—"}
								</td>
								<td className="px-4 py-3 max-lg:hidden">
									<Etiquettes liste={c.etiquettes} />
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</>
	);
}

type Brouillon = {
	mode: "offre" | "spontanee";
	entrepriseId: string;
	offreId: string;
	contactId: string;
	cvId: string;
	poste: string;
	canal: string;
	statut: Statut;
	dateEnvoi: string;
	lettre: string;
	notes: string;
	etiquettes: string;
};

function FormulaireCandidature({
	initial,
	onValider,
	libelleBouton,
	onAnnuler,
}: {
	initial: Brouillon;
	onValider: (corps: unknown) => Promise<unknown>;
	libelleBouton: string;
	onAnnuler?: () => void;
}) {
	const id = useId();
	const entreprises = useRessource<Entreprise>("/entreprises").liste.data ?? [];
	const offres = useRessource<Offre>("/offres").liste.data ?? [];
	const contacts = useRessource<Contact>("/contacts").liste.data ?? [];
	const docs = useRessource<Document>("/documents").liste.data ?? [];
	const profil = useQuery({
		queryKey: ["profil"],
		queryFn: () => api<Profil>("/profil"),
	}).data;
	const [b, setB] = useState(initial);
	const [erreur, setErreur] = useState("");
	const [enCours, setEnCours] = useState(false);
	const maj = (champs: Partial<Brouillon>) => setB({ ...b, ...champs });
	const entrepriseChoisie =
		b.mode === "offre"
			? offres.find((o) => o.id === b.offreId)?.entrepriseId
			: b.entrepriseId;
	const cvs = docs.filter((d) => d.type === "cv");
	const lettres = docs.filter((d) => d.type === "lettre");

	async function envoyer(e: FormEvent) {
		e.preventDefault();
		setEnCours(true);
		setErreur("");
		const { mode, etiquettes, ...reste } = b;
		try {
			await onValider({
				...reste,
				entrepriseId: mode === "offre" ? "" : b.entrepriseId,
				offreId: mode === "offre" ? b.offreId : "",
				etiquettes: etiquettes
					.split(",")
					.map((t) => t.trim())
					.filter(Boolean),
			});
		} catch (err) {
			setErreur((err as Error).message);
			setEnCours(false);
		}
	}

	const offreChoisie = offres.find((o) => o.id === b.offreId);
	const contactsEntreprise = contacts.filter(
		(ct) => ct.entrepriseId === entrepriseChoisie,
	);
	const nomEntreprise = (eid?: string) =>
		entreprises.find((x) => x.id === eid)?.nom ?? "";

	const champLibelle = (
		cle: string,
		libelle: string,
		controle: React.ReactNode,
		aide?: React.ReactNode,
	) => (
		<div className="flex flex-col gap-1.5">
			<label
				htmlFor={`${id}-${cle}`}
				className="inline-flex items-center gap-1.5 text-sm font-medium"
			>
				<IconeChamp libelle={libelle} />
				{libelle}
			</label>
			{controle}
			{aide && <p className={`text-xs ${discret}`}>{aide}</p>}
		</div>
	);

	// Une étape numérotée : un titre clair, une phrase d'aide, puis ses champs.
	const etape = (
		numero: number,
		titre: string,
		aide: string,
		contenu: React.ReactNode,
	) => (
		<section
			aria-labelledby={`${id}-etape-${numero}`}
			className={`${carte} gap-4`}
		>
			<div className="flex items-start gap-3">
				<span
					aria-hidden="true"
					className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-700 text-xs font-bold text-white dark:bg-accent-300 dark:text-zinc-950"
				>
					{numero}
				</span>
				<div className="flex flex-col">
					<h2 id={`${id}-etape-${numero}`} className="text-base">
						{titre}
					</h2>
					<p className={`text-sm ${discret}`}>{aide}</p>
				</div>
			</div>
			<div className="flex flex-col gap-4 sm:pl-10">{contenu}</div>
		</section>
	);

	const modes = [
		{
			valeur: "offre" as const,
			titre: "Depuis une offre",
			texte: "L'entreprise, le poste et le lien sont repris de l'offre.",
		},
		{
			valeur: "spontanee" as const,
			titre: "Candidature spontanée",
			texte: "Vous écrivez à une entreprise sans offre publiée.",
		},
	];

	return (
		<form onSubmit={envoyer} className="flex max-w-3xl flex-col gap-4">
			{etape(
				1,
				"Pour quoi postulez-vous ?",
				"Choisissez une offre enregistrée, ou une entreprise pour une candidature spontanée.",
				<>
					<fieldset className="grid gap-3 sm:grid-cols-2">
						<legend className="sr-only">Type de candidature</legend>
						{modes.map((m) => (
							<label
								key={m.valeur}
								className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors ${
									b.mode === m.valeur
										? "border-accent-700 bg-accent-50 dark:border-accent-300 dark:bg-accent-950"
										: "border-zinc-300 hover:border-zinc-400 dark:border-zinc-700 dark:hover:border-zinc-600"
								}`}
							>
								<input
									type="radio"
									name={`${id}-mode`}
									checked={b.mode === m.valeur}
									onChange={() => maj({ mode: m.valeur, contactId: "" })}
									className="mt-1"
								/>
								<span className="flex flex-col">
									<span className="font-medium">{m.titre}</span>
									<span className={`text-sm ${discret}`}>{m.texte}</span>
								</span>
							</label>
						))}
					</fieldset>

					{b.mode === "offre" ? (
						offres.length === 0 ? (
							<EtatVide
								titre="Aucune offre enregistrée"
								action={
									<span className="flex flex-wrap gap-2">
										<Link to="/recherche" className={boutonSecondaire}>
											Rechercher des offres
										</Link>
										<Link to="/offres" className={boutonSecondaire}>
											Ajouter une offre
										</Link>
									</span>
								}
							>
								Enregistrez d'abord l'offre, ou choisissez « Candidature
								spontanée ».
							</EtatVide>
						) : (
							champLibelle(
								"offre",
								"Offre",
								<select
									id={`${id}-offre`}
									required
									value={b.offreId}
									onChange={(e) => {
										const o = offres.find((x) => x.id === e.target.value);
										maj({
											offreId: e.target.value,
											poste: o?.intitule ?? b.poste,
											contactId: "",
										});
									}}
									className={champ}
								>
									<option value="">Choisir une offre…</option>
									{offres.map((o) => (
										<option key={o.id} value={o.id}>
											{o.intitule} · {nomEntreprise(o.entrepriseId)}
											{o.expiree ? " (expirée)" : ""}
										</option>
									))}
								</select>,
								offreChoisie && (
									<>
										{nomEntreprise(offreChoisie.entrepriseId)}
										{offreChoisie.lieu && ` · ${offreChoisie.lieu}`}
										{offreChoisie.expiree && " · offre expirée"}
									</>
								),
							)
						)
					) : entreprises.length === 0 ? (
						<EtatVide
							titre="Aucune entreprise enregistrée"
							action={
								<Link to="/entreprises" className={boutonSecondaire}>
									Ajouter une entreprise
								</Link>
							}
						>
							Ajoutez l'entreprise à laquelle vous écrivez, puis revenez ici.
						</EtatVide>
					) : (
						champLibelle(
							"entreprise",
							"Entreprise",
							<select
								id={`${id}-entreprise`}
								required
								value={b.entrepriseId}
								onChange={(e) =>
									maj({ entrepriseId: e.target.value, contactId: "" })
								}
								className={champ}
							>
								<option value="">Choisir une entreprise…</option>
								{entreprises.map((x) => (
									<option key={x.id} value={x.id}>
										{x.nom}
									</option>
								))}
							</select>,
							<>
								Elle n'est pas dans la liste ?{" "}
								<Link to="/entreprises" className={lien}>
									Ajoutez-la
								</Link>
								.
							</>,
						)
					)}
				</>,
			)}

			{etape(
				2,
				"Le poste et le contact",
				"Le poste est prérempli depuis l'offre ; vous pouvez le préciser.",
				<>
					{champLibelle(
						"poste",
						"Intitulé du poste",
						<input
							id={`${id}-poste`}
							required
							maxLength={200}
							placeholder="Par exemple : Alternance développeur web"
							value={b.poste}
							onChange={(e) => maj({ poste: e.target.value })}
							className={champ}
						/>,
					)}
					<div className="grid gap-4 sm:grid-cols-2">
						{champLibelle(
							"contact",
							"Contact (facultatif)",
							<select
								id={`${id}-contact`}
								value={b.contactId}
								onChange={(e) => maj({ contactId: e.target.value })}
								className={champ}
								disabled={!entrepriseChoisie}
							>
								<option value="">Aucun</option>
								{contactsEntreprise.map((ct) => (
									<option key={ct.id} value={ct.id}>
										{ct.nom}
										{ct.role && ` (${ct.role})`}
									</option>
								))}
							</select>,
							!entrepriseChoisie
								? "Choisissez d'abord l'offre ou l'entreprise."
								: contactsEntreprise.length === 0 &&
										"Aucun contact pour cette entreprise : ajoutez-en un depuis sa fiche.",
						)}
						{champLibelle(
							"canal",
							"Canal (facultatif)",
							<select
								id={`${id}-canal`}
								value={b.canal}
								onChange={(e) => maj({ canal: e.target.value })}
								className={champ}
							>
								<option value="">Pas encore choisi</option>
								{canaux.map((c) => (
									<option key={c}>{c}</option>
								))}
							</select>,
						)}
					</div>
				</>,
			)}

			{etape(
				3,
				"Vos documents",
				"Votre CV n'est jamais modifié. Après la création, l'IA peut aussi rédiger un brouillon de lettre.",
				<>
					{champLibelle(
						"cv",
						"CV",
						<select
							id={`${id}-cv`}
							value={b.cvId}
							onChange={(e) => maj({ cvId: e.target.value })}
							className={champ}
						>
							<option value="">Aucun CV</option>
							{cvs.map((cv) => (
								<option key={cv.id} value={cv.id}>
									{cv.nom}
									{cv.parDefaut ? " (par défaut)" : ""}
								</option>
							))}
							{b.cvId && !cvs.some((cv) => cv.id === b.cvId) && (
								<option value={b.cvId}>CV masqué de vos documents</option>
							)}
						</select>,
						cvs.length === 0 && (
							<>
								Aucun CV importé :{" "}
								<Link to="/documents" className={lien}>
									importez-le dans vos documents
								</Link>
								.
							</>
						),
					)}
					{champLibelle(
						"modele-relance",
						"Partir d'un modèle de lettre (facultatif)",
						<select
							id={`${id}-modele-relance`}
							value=""
							onChange={(e) => {
								const m = modelesLettre.find((x) => x.id === e.target.value);
								if (!m) return;
								if (
									b.lettre.trim() &&
									!window.confirm(
										"Remplacer la lettre déjà saisie par ce modèle ?",
									)
								)
									return;
								maj({
									lettre: remplirModele(m.texte, {
										...profil?.valeurs,
										competences: profil?.valeurs.competences
											?.split(/\n+/)
											.join(", "),
										poste: b.poste,
										entreprise: nomEntreprise(entrepriseChoisie),
									}),
								});
							}}
							className={champ}
						>
							<option value="">Choisir un modèle…</option>
							{modelesLettre.map((m) => (
								<option key={m.id} value={m.id}>
									{m.nom} : {m.description}
								</option>
							))}
						</select>,
						"Rempli avec votre profil et cette candidature ; chaque « [à compléter] » reste à écrire.",
					)}
					{lettres.length > 0 &&
						champLibelle(
							"modele",
							"Partir d'une lettre enregistrée (facultatif)",
							<select
								id={`${id}-modele`}
								value=""
								onChange={(e) =>
									maj({
										lettre:
											lettres.find((l) => l.id === e.target.value)?.contenu ??
											b.lettre,
									})
								}
								className={champ}
							>
								<option value="">Choisir une lettre…</option>
								{lettres.map((l) => (
									<option key={l.id} value={l.id}>
										{l.nom}
									</option>
								))}
							</select>,
							"Son texte est copié ci-dessous, vous pouvez l'adapter.",
						)}
					{champLibelle(
						"lettre",
						"Lettre de motivation (facultatif)",
						<textarea
							id={`${id}-lettre`}
							rows={6}
							maxLength={20000}
							value={b.lettre}
							onChange={(e) => maj({ lettre: e.target.value })}
							className={champ}
						/>,
					)}
				</>,
			)}

			{etape(
				4,
				"Où en êtes-vous ?",
				"Laissez « Brouillon » tant que vous n'avez pas postulé : Relance vous aidera à préparer l'envoi.",
				<>
					<div className="grid gap-4 sm:grid-cols-2">
						{champLibelle(
							"statut",
							"Statut",
							<select
								id={`${id}-statut`}
								value={b.statut}
								onChange={(e) => maj({ statut: e.target.value as Statut })}
								className={champ}
							>
								{statuts.map((s) => (
									<option key={s} value={s}>
										{libellesStatut[s]}
									</option>
								))}
							</select>,
						)}
						{b.statut !== "brouillon" &&
							champLibelle(
								"date",
								"Date d'envoi",
								<input
									id={`${id}-date`}
									type="date"
									value={b.dateEnvoi}
									onChange={(e) => maj({ dateEnvoi: e.target.value })}
									className={champ}
								/>,
								"Vide : la date du jour est utilisée.",
							)}
					</div>
					<Deroulant
						titre="Plus d'options"
						aide="Notes et étiquettes"
						icone="aucune"
						ouvert={!!(b.notes || b.etiquettes)}
					>
						<div className="flex flex-col gap-4">
							{champLibelle(
								"notes",
								"Notes",
								<textarea
									id={`${id}-notes`}
									rows={3}
									maxLength={5000}
									value={b.notes}
									onChange={(e) => maj({ notes: e.target.value })}
									className={champ}
								/>,
							)}
							{champLibelle(
								"etiquettes",
								"Étiquettes",
								<input
									id={`${id}-etiquettes`}
									value={b.etiquettes}
									placeholder="test technique, accusé de réception"
									onChange={(e) => maj({ etiquettes: e.target.value })}
									className={champ}
								/>,
								"Séparées par des virgules.",
							)}
						</div>
					</Deroulant>
				</>,
			)}

			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			{/* Actions toujours à portée de main, en bas de l'écran sur mobile. */}
			<div
				data-barre-actions
				className="flex gap-2 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:border-t max-sm:border-zinc-200 max-sm:bg-white max-sm:px-4 max-sm:pt-3 max-sm:pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:max-sm:border-zinc-800 dark:max-sm:bg-zinc-900"
			>
				<button type="submit" className={bouton} disabled={enCours}>
					{enCours ? "Enregistrement…" : libelleBouton}
				</button>
				{onAnnuler && (
					<button
						type="button"
						className={boutonSecondaire}
						onClick={onAnnuler}
					>
						Annuler
					</button>
				)}
			</div>
		</form>
	);
}

export function PageNouvelleCandidature() {
	const [params] = useSearchParams();
	const navigate = useNavigate();
	const qc = useQueryClient();
	const docs = useRessource<Document>("/documents").liste.data;
	const offres = useRessource<Offre>("/offres").liste.data;
	if (!docs || !offres) return <Chargement gabarit="formulaire" />;
	const offreId = params.get("offre") ?? "";
	const initial: Brouillon = {
		mode: params.has("entreprise") ? "spontanee" : "offre",
		entrepriseId: params.get("entreprise") ?? "",
		offreId,
		contactId: "",
		cvId: docs.find((d) => d.type === "cv" && d.parDefaut)?.id ?? "",
		poste: offres.find((o) => o.id === offreId)?.intitule ?? "",
		canal: "",
		statut: "brouillon",
		dateEnvoi: "",
		lettre: "",
		notes: "",
		etiquettes: "",
	};
	return (
		<>
			<EnTete
				retour={{ vers: "/candidatures", libelle: "Candidatures" }}
				titre="Nouvelle candidature"
				description="Quatre étapes rapides. Seuls l'offre (ou l'entreprise) et le poste sont obligatoires ; le reste peut attendre."
			/>
			<FormulaireCandidature
				initial={initial}
				libelleBouton="Créer la candidature"
				onAnnuler={() => navigate(-1)}
				onValider={async (corps) => {
					const { id } = await api<{ id: string }>(
						"/candidatures",
						json("POST", corps),
					);
					await qc.invalidateQueries();
					navigate(`/candidatures/${id}`);
				}}
			/>
		</>
	);
}

export function PageCandidature() {
	const { id = "" } = useParams();
	const navigate = useNavigate();
	const qc = useQueryClient();
	const { candidatures, nomEntreprise } = useDonnees();
	const contacts = useRessource<Contact>("/contacts").liste.data ?? [];
	const docs = useRessource<Document>("/documents").liste.data ?? [];
	const historique = useQuery({
		queryKey: ["/candidatures", id, "historique"],
		queryFn: () => api<Evenement[]>(`/candidatures/${id}/historique`),
	});
	const [edition, setEdition] = useState(false);
	const [erreur, setErreur] = useState("");
	const [envoyee, setEnvoyee] = useState(false);
	const [reponse, setReponse] = useState({ texte: "", date: aujourdhui() });
	const idForm = useId();

	if (!candidatures.liste.data) return <Chargement gabarit="liste" />;
	const c = candidatures.liste.data.find((x) => x.id === id);
	if (!c)
		return (
			<>
				<h1>Candidature introuvable</h1>
				<Link to="/candidatures" className={lien}>
					Retour aux candidatures
				</Link>
			</>
		);
	const contactLie = contacts.find((ct) => ct.id === c.contactId);
	const cv = docs.find((d) => d.id === c.cvId);
	const agir = (p: Promise<unknown>) => p.catch((e) => setErreur(e.message));
	const changer = (_: string, statut: Statut) =>
		agir(candidatures.modifier(c.id, { statut }));

	async function ajouterReponse(e: FormEvent) {
		e.preventDefault();
		setErreur("");
		await agir(
			api(`/candidatures/${id}/reponses`, json("POST", reponse)).then(() => {
				setReponse({ texte: "", date: aujourdhui() });
				return qc.invalidateQueries();
			}),
		);
	}

	if (edition)
		return (
			<>
				<h1>Modifier « {c.poste} »</h1>
				<FormulaireCandidature
					initial={{
						...c,
						mode: c.offreId ? "offre" : "spontanee",
						offreId: c.offreId ?? "",
						contactId: c.contactId ?? "",
						cvId: c.cvId ?? "",
						etiquettes: c.etiquettes.join(", "),
					}}
					libelleBouton="Enregistrer"
					onAnnuler={() => setEdition(false)}
					onValider={(corps) =>
						candidatures.modifier(c.id, corps).then(() => setEdition(false))
					}
				/>
			</>
		);

	const infos: [string, React.ReactNode][] = [
		[
			"Entreprise",
			<Link key="e" to={`/entreprises/${c.entrepriseId}`} className={lien}>
				{nomEntreprise(c.entrepriseId)}
			</Link>,
		],
		["Type", c.offreId ? "Depuis une offre" : "Spontanée"],
		[
			"Contact",
			contactLie &&
				`${contactLie.nom}${contactLie.role ? ` (${contactLie.role})` : ""}`,
		],
		["Canal", c.canal],
		["Date d'envoi", c.statut !== "brouillon" && dateFr(c.dateEnvoi)],
		["Source", c.source],
		[
			"Lien de l'offre",
			c.lien && (
				<a
					key="l"
					href={c.lien}
					target="_blank"
					rel="noreferrer"
					className="break-all underline"
				>
					{c.lien}
				</a>
			),
		],
		[
			"CV utilisé",
			c.cvId && (
				<a
					key="cv"
					href={`/api/documents/${c.cvId}/fichier`}
					// Un DOCX se télécharge : pas d'onglet vide.
					{...(cv?.format === "docx"
						? { download: "" }
						: { target: "_blank", rel: "noreferrer" })}
					className={lien}
				>
					{cv?.nom ?? "CV masqué de vos documents"} (
					{cv?.format === "docx" ? "télécharger" : "aperçu"})
				</a>
			),
		],
	];

	const preparation = (
		<>
			<PreparerEnvoi
				c={c}
				onModifier={() => setEdition(true)}
				onEnvoyee={() => {
					setEnvoyee(true);
					window.scrollTo({ top: 0 });
				}}
			/>

			<BrouillonsIa
				candidatureId={c.id}
				poste={c.poste}
				spontanee={!c.offreId}
				envoyee={c.statut !== "brouillon"}
				onUtiliserLettre={(lettre) => candidatures.modifier(c.id, { lettre })}
			/>
		</>
	);
	const suivi = (
		<>
			<RappelsCandidature candidatureId={c.id} poste={c.poste} />

			{c.statut !== "brouillon" && (
				<details className={carte}>
					<summary className="font-semibold">Ajouter une réponse reçue</summary>
					<form onSubmit={ajouterReponse} className="flex flex-col gap-3">
						<label htmlFor={`${idForm}-texte`} className="font-medium">
							Texte de la réponse (collez le message reçu)
						</label>
						<textarea
							id={`${idForm}-texte`}
							required
							rows={4}
							maxLength={20000}
							value={reponse.texte}
							onChange={(e) =>
								setReponse({ ...reponse, texte: e.target.value })
							}
							className={champ}
						/>
						<label htmlFor={`${idForm}-date`} className="font-medium">
							Reçue le
						</label>
						<input
							id={`${idForm}-date`}
							type="date"
							required
							value={reponse.date}
							onChange={(e) => setReponse({ ...reponse, date: e.target.value })}
							className={champ}
						/>
						<button type="submit" className={bouton}>
							Ajouter la réponse
						</button>
					</form>
				</details>
			)}
		</>
	);

	return (
		<>
			<EnTete
				retour={{ vers: "/candidatures", libelle: "Candidatures" }}
				titre={c.poste}
				description={
					<span className="flex flex-wrap items-center gap-x-2 gap-y-1">
						{closes.some((x) => x === c.statut) && (
							<BadgeStatut statut={c.statut} />
						)}
						<Link to={`/entreprises/${c.entrepriseId}`} className={lien}>
							{nomEntreprise(c.entrepriseId)}
						</Link>
						{c.statut !== "brouillon" && c.dateEnvoi && (
							<span>· envoyée le {dateFr(c.dateEnvoi)}</span>
						)}
						<Silence c={c} />
					</span>
				}
				actions={
					<>
						<button
							type="button"
							className={boutonSecondaire}
							onClick={() => setEdition(true)}
						>
							Modifier
						</button>
						<button
							type="button"
							className={boutonTexte}
							onClick={() =>
								window.confirm(
									`Supprimer la candidature « ${c.poste} » et son historique ? Cette action est définitive.`,
								) &&
								agir(
									candidatures
										.supprimer(c.id)
										.then(() => navigate("/candidatures")),
								)
							}
						>
							Supprimer
						</button>
					</>
				}
			/>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			{envoyee && c.statut === "envoyee" && (
				<p role="status" className={succes}>
					Candidature envoyée. Votre relance est programmée dans les rappels.
				</p>
			)}
			<Parcours c={c} changer={changer} />

			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
				<div className="flex min-w-0 flex-col gap-4">
					{/* Avant l'envoi, on prépare ; après, on suit. */}
					{c.statut === "brouillon" ? (
						<>
							{preparation}
							{suivi}
						</>
					) : (
						<>
							{suivi}
							{preparation}
						</>
					)}

					<section aria-labelledby={`${idForm}-hist`} className={carte}>
						<h2 id={`${idForm}-hist`}>Historique</h2>
						{historique.data?.length ? (
							<ol className="flex flex-col gap-3 border-l-2 border-zinc-200 pl-4 dark:border-zinc-800">
								{historique.data.map((ev) => (
									<li key={ev.id} className="relative text-sm">
										<span
											aria-hidden="true"
											className="absolute top-1.5 -left-[1.4rem] size-2.5 rounded-full border-2 border-white bg-accent-600 dark:border-zinc-900 dark:bg-accent-400"
										/>
										<span className={`block text-xs ${discret}`}>
											{dateFr(ev.date)}
										</span>
										{ev.type === "statut" ? (
											<>Statut : {libellesStatut[ev.statut ?? "brouillon"]}</>
										) : (
											<>
												Réponse reçue
												<p className="mt-1 whitespace-pre-line">{ev.texte}</p>
											</>
										)}
									</li>
								))}
							</ol>
						) : (
							<p className={`text-sm ${discret}`}>
								Les changements de statut et les réponses s'afficheront ici.
							</p>
						)}
					</section>
				</div>
				<aside className="flex flex-col gap-4 lg:sticky lg:top-6">
					<section className={carte}>
						<h2>Informations</h2>
						<dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
							{infos
								.filter(([, v]) => v)
								.map(([k, v]) => (
									<div key={k} className="contents">
										<dt
											className={`inline-flex items-center gap-1.5 ${discret}`}
										>
											<IconeChamp libelle={k} />
											{k}
										</dt>
										<dd className="min-w-0 break-words">{v}</dd>
									</div>
								))}
						</dl>
						<Etiquettes liste={c.etiquettes} />
					</section>
					{c.notes && (
						<section className={carte}>
							<h2>Notes</h2>
							<p className="text-sm whitespace-pre-line">{c.notes}</p>
						</section>
					)}
					{c.lettre && (
						<details className={carte}>
							<summary className="font-semibold">
								Lettre de la candidature
							</summary>
							<p className="mt-2 text-sm whitespace-pre-line">{c.lettre}</p>
						</details>
					)}
				</aside>
			</div>
		</>
	);
}

export function CandidaturesEntreprise({
	entrepriseId,
}: {
	entrepriseId: string;
}) {
	const liste = useRessource<Candidature>("/candidatures").liste.data ?? [];
	const siennes = liste.filter((c) => c.entrepriseId === entrepriseId);
	return (
		<section
			aria-labelledby="titre-candidatures"
			className="flex flex-col gap-3"
		>
			<h2 id="titre-candidatures">Candidatures</h2>
			{siennes.length === 0 ? (
				<p className={discret}>Aucune candidature.</p>
			) : (
				<ul className="flex flex-col gap-1">
					{siennes.map((c) => (
						<li key={c.id}>
							<Link to={`/candidatures/${c.id}`} className={lien}>
								{c.poste}
							</Link>{" "}
							<span className={discret}>· {libellesStatut[c.statut]}</span>
						</li>
					))}
				</ul>
			)}
			<Link
				to={`/candidatures/nouvelle?entreprise=${entrepriseId}`}
				className={`${boutonSecondaire} self-start`}
			>
				Candidature spontanée
			</Link>
		</section>
	);
}

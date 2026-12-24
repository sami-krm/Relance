import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { Link } from "react-router";
import {
	ajouterJours,
	type Candidature,
	type Entreprise,
	type Rappel,
	type Reglages,
	type TypeRappel,
	typesRappel,
} from "../shared/schemas";
import { joursSansReponse } from "../shared/statistiques";
import { api, json, useRessource } from "./api";
import { Calendrier } from "./calendrier";
import { MesDonnees } from "./compte";
import { AccordIa } from "./ia";
import {
	alerte,
	Badge,
	bouton,
	boutonSecondaire,
	boutonTexte,
	Chargement,
	carte,
	champ,
	discret,
	EnTete,
	EtatVide,
	lien,
} from "./ui";

const aujourdhui = () => new Date().toLocaleDateString("sv-SE");
const enDate = (iso: string, format: Intl.DateTimeFormatOptions) =>
	new Date(`${iso}T00:00`).toLocaleDateString("fr-FR", format);

// Le jour et le mois sont déjà dans la marge : ici, ce que ça veut dire pour aujourd'hui.
function quand(r: Rappel) {
	const ecart = (Date.parse(r.date) - Date.parse(aujourdhui())) / 86_400_000;
	const jour =
		ecart === 0
			? "aujourd'hui"
			: ecart === 1
				? "demain"
				: ecart < 0 && r.statut === "a_faire"
					? `en retard de ${-ecart} jour${ecart < -1 ? "s" : ""}`
					: enDate(r.date, { weekday: "long" });
	return `${jour}${r.heure ? ` à ${r.heure.replace(":", "\u00a0h\u00a0")}` : ""}`;
}

// La page de cahier : dates à gauche de la marge rouge, choses à faire à droite.
const ligneCahier = "grid grid-cols-[3.75rem_minmax(0,1fr)]";
const marge = "border-r-2 border-marge/40 dark:border-marge-clair/40";

// Un lieu peut être une adresse ou un lien de visio ; seul un vrai lien web est cliquable.
function Lieu({ lieu }: { lieu: string }) {
	if (!/^https?:\/\/\S+$/i.test(lieu))
		return <span className={`text-sm break-words ${discret}`}>{lieu}</span>;
	return (
		<a
			href={lieu}
			target="_blank"
			rel="noreferrer"
			className={`text-sm break-all ${lien}`}
		>
			{lieu}
		</a>
	);
}

function ChampsEntretien({
	heure,
	lieu,
	onChange,
}: {
	heure: string;
	lieu: string;
	onChange: (v: { heure: string; lieu: string }) => void;
}) {
	const id = useId();
	return (
		<>
			<label htmlFor={`${id}-heure`} className="font-medium">
				Heure (heure de Paris)
			</label>
			<input
				id={`${id}-heure`}
				type="time"
				value={heure}
				onChange={(e) => onChange({ heure: e.target.value, lieu })}
				className={`${champ} min-w-0`}
			/>
			<label htmlFor={`${id}-lieu`} className="font-medium">
				Adresse ou lien de la visio
			</label>
			<input
				id={`${id}-lieu`}
				maxLength={500}
				value={lieu}
				onChange={(e) => onChange({ heure, lieu: e.target.value })}
				className={`${champ} min-w-0`}
			/>
		</>
	);
}

function useReglages() {
	return useQuery({
		queryKey: ["/reglages"],
		queryFn: () => api<Reglages>("/reglages"),
	});
}

function ElementRappel({
	r,
	candidature,
	onErreur,
	bref = false,
}: {
	r: Rappel;
	candidature?: Candidature;
	onErreur: (m: string) => void;
	// Sur la page Aujourd'hui : l'essentiel, sans modification ni suppression.
	bref?: boolean;
}) {
	const entreprises = useRessource<Entreprise>("/entreprises").liste.data;
	const { modifier, supprimer } = useRessource<Rappel>("/rappels");
	const [date, setDate] = useState("");
	const [details, setDetails] = useState({ heure: r.heure, lieu: r.lieu });
	const [enregistre, setEnregistre] = useState(false);
	const id = useId();
	const agir = (p: Promise<unknown>) => p.catch((e) => onErreur(e.message));
	// Un report part de la date prévue, ou d'aujourd'hui si elle est passée.
	const reporter = (jours: number) => {
		// biome-ignore lint/complexity/useMathMinMax: dates texte AAAA-MM-JJ, Math.max donnerait NaN.
		const depart = r.date < aujourdhui() ? aujourdhui() : r.date;
		agir(modifier(r.id, { date: ajouterJours(depart, jours) }));
	};
	const fait = r.statut === "fait";

	const enRetard = !fait && r.date < aujourdhui();

	return (
		<li
			className={`${ligneCahier} border-t border-zinc-100 dark:border-zinc-800`}
		>
			<time
				dateTime={r.date}
				className={`flex flex-col items-end gap-1 py-3 pr-3 leading-none ${marge} ${
					enRetard ? "text-marge dark:text-marge-clair" : fait ? discret : ""
				}`}
			>
				<span className="font-titre text-xl leading-none font-bold tabular-nums">
					{enDate(r.date, { day: "numeric" })}
				</span>
				<span className="text-xs">{enDate(r.date, { month: "short" })}</span>
			</time>
			<div className="flex items-start gap-3 py-3 pl-3 max-sm:flex-wrap">
				<button
					type="button"
					aria-pressed={fait}
					onClick={() =>
						agir(modifier(r.id, { statut: fait ? "a_faire" : "fait" }))
					}
					className={`flex size-6 shrink-0 items-center justify-center rounded-md border-2 text-xs font-bold transition-colors ${
						fait
							? "border-accent-600 bg-accent-600 text-white dark:border-accent-400 dark:bg-accent-400 dark:text-accent-950"
							: "border-zinc-400 hover:border-accent-500 dark:border-zinc-600"
					}`}
				>
					<span aria-hidden="true">{fait ? "✓" : ""}</span>
					<span className="sr-only">
						{fait ? "Remettre à faire" : "Marquer comme fait"} : {r.titre}
					</span>
				</button>
				<div className="flex min-w-0 flex-1 flex-col gap-0.5">
					<span
						className={`font-medium ${fait ? `line-through ${discret}` : ""}`}
					>
						{r.titre}
					</span>
					<span className={`text-sm ${discret}`}>
						{typesRappel[r.type]} ·{" "}
						<span
							className={
								enRetard ? "font-medium text-marge dark:text-marge-clair" : ""
							}
						>
							{quand(r)}
						</span>
					</span>
					{r.lieu && <Lieu lieu={r.lieu} />}
					{candidature && (
						<Link
							to={`/candidatures/${candidature.id}`}
							className={`text-sm ${lien}`}
						>
							{entreprises?.find((e) => e.id === candidature.entrepriseId)
								?.nom ?? candidature.poste}
						</Link>
					)}
					{!bref && !fait && r.type === "entretien" && (
						<details className="mt-1">
							<summary className={`cursor-pointer text-sm ${discret}`}>
								Heure et lieu<span className="sr-only"> : {r.titre}</span>
							</summary>
							<form
								className="mt-2 flex flex-col gap-2 text-sm"
								onSubmit={(e) => {
									e.preventDefault();
									agir(modifier(r.id, details).then(() => setEnregistre(true)));
								}}
							>
								<ChampsEntretien
									{...details}
									onChange={(v) => {
										setDetails(v);
										setEnregistre(false);
									}}
								/>
								<button
									type="submit"
									className={`${boutonSecondaire} self-start`}
								>
									Enregistrer
								</button>
								{enregistre && <p role="status">Heure et lieu enregistrés.</p>}
							</form>
						</details>
					)}
				</div>
				<div
					className={`flex shrink-0 items-center max-sm:-ml-2 ${bref ? "" : "max-sm:w-full max-sm:pl-9"}`}
				>
					{!fait && (
						<details className="relative">
							<summary className={`${boutonTexte} list-none`}>
								Reporter<span className="sr-only"> : {r.titre}</span>
							</summary>
							<div
								className={`absolute z-20 mt-1 flex w-64 ${bref ? "right-0" : "right-0 max-sm:right-auto max-sm:left-0"} flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-lg dark:border-zinc-700 dark:bg-zinc-900`}
							>
								<div className="flex gap-2">
									<button
										type="button"
										className={`${boutonSecondaire} grow`}
										onClick={() => reporter(3)}
									>
										+3 jours
									</button>
									<button
										type="button"
										className={`${boutonSecondaire} grow`}
										onClick={() => reporter(7)}
									>
										+1 semaine
									</button>
								</div>
								<label htmlFor={id} className={`text-sm ${discret}`}>
									Ou à une date précise
								</label>
								<div className="flex gap-2">
									<input
										id={id}
										type="date"
										value={date}
										onChange={(e) => setDate(e.target.value)}
										className={`${champ} min-w-0 grow py-1 text-sm`}
									/>
									<button
										type="button"
										className={boutonSecondaire}
										disabled={!date}
										onClick={() =>
											agir(modifier(r.id, { date }).then(() => setDate("")))
										}
									>
										OK
									</button>
								</div>
							</div>
						</details>
					)}
					{!bref && (
						<button
							type="button"
							className={boutonTexte}
							onClick={() =>
								window.confirm(`Supprimer le rappel « ${r.titre} » ?`) &&
								agir(supprimer(r.id))
							}
						>
							Supprimer<span className="sr-only"> : {r.titre}</span>
						</button>
					)}
				</div>
			</div>
		</li>
	);
}

function NouveauRappel({
	candidatures,
	candidatureId,
	posteParDefaut,
}: {
	candidatures?: Candidature[];
	candidatureId?: string;
	posteParDefaut?: string;
}) {
	const id = useId();
	const { creer } = useRessource<Rappel>("/rappels");
	const vide = {
		type: "relance" as TypeRappel,
		titre: posteParDefaut ? `Relancer « ${posteParDefaut} »` : "",
		date: ajouterJours(aujourdhui(), 7),
		heure: "",
		lieu: "",
		candidatureId: candidatureId ?? "",
	};
	const [r, setR] = useState(vide);
	const [erreur, setErreur] = useState("");

	async function envoyer(e: FormEvent) {
		e.preventDefault();
		setErreur("");
		try {
			await creer(r.type === "entretien" ? r : { ...r, heure: "", lieu: "" });
			setR(vide);
		} catch (err) {
			setErreur((err as Error).message);
		}
	}

	return (
		<form onSubmit={envoyer} className="flex flex-col gap-3">
			<label htmlFor={`${id}-type`} className="font-medium">
				Type
			</label>
			<select
				id={`${id}-type`}
				value={r.type}
				onChange={(e) => setR({ ...r, type: e.target.value as TypeRappel })}
				className={champ}
			>
				{Object.entries(typesRappel).map(([v, l]) => (
					<option key={v} value={v}>
						{l}
					</option>
				))}
			</select>
			<label htmlFor={`${id}-titre`} className="font-medium">
				Titre (obligatoire)
			</label>
			<input
				id={`${id}-titre`}
				required
				maxLength={200}
				value={r.titre}
				onChange={(e) => setR({ ...r, titre: e.target.value })}
				className={champ}
			/>
			<label htmlFor={`${id}-date`} className="font-medium">
				Date
			</label>
			<input
				id={`${id}-date`}
				type="date"
				required
				value={r.date}
				onChange={(e) => setR({ ...r, date: e.target.value })}
				className={champ}
			/>
			{r.type === "entretien" && (
				<ChampsEntretien
					heure={r.heure}
					lieu={r.lieu}
					onChange={(v) => setR({ ...r, ...v })}
				/>
			)}
			{candidatures && (
				<>
					<label htmlFor={`${id}-cand`} className="font-medium">
						Candidature liée
					</label>
					<select
						id={`${id}-cand`}
						value={r.candidatureId}
						onChange={(e) => setR({ ...r, candidatureId: e.target.value })}
						className={champ}
					>
						<option value="">Aucune</option>
						{candidatures.map((c) => (
							<option key={c.id} value={c.id}>
								{c.poste}
							</option>
						))}
					</select>
				</>
			)}
			<button type="submit" className={bouton}>
				Ajouter le rappel
			</button>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
		</form>
	);
}

export function Agenda({
	groupes,
	candidatures,
	onErreur,
	bref,
}: {
	groupes: [string, Rappel[]][];
	candidatures: Candidature[];
	onErreur: (m: string) => void;
	bref?: boolean;
}) {
	const pleins = groupes.filter(([, rappels]) => rappels.length);
	if (!pleins.length) return null;
	return (
		<div className="rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
			{pleins.map(([titre, rappels]) => (
				<section key={titre}>
					<div className={ligneCahier}>
						<span aria-hidden="true" className={marge} />
						<h2 className="flex items-baseline gap-2 px-3 pt-5 pb-2">
							{titre}
							<span className={`text-sm font-normal tabular-nums ${discret}`}>
								{rappels.length}
							</span>
						</h2>
					</div>
					<ul>
						{rappels.map((r) => (
							<ElementRappel
								key={r.id}
								r={r}
								candidature={candidatures.find((c) => c.id === r.candidatureId)}
								onErreur={onErreur}
								bref={bref}
							/>
						))}
					</ul>
				</section>
			))}
		</div>
	);
}

// Le compteur de silence : discret au début, orange quand il est temps de relancer, rouge au-delà du délai choisi.
export function Silence({ c }: { c: Candidature }) {
	const reglages = useReglages().data;
	const jours = joursSansReponse(c, aujourdhui());
	if (jours === null || !reglages) return null;
	return (
		<Badge
			taille="sm"
			icone="aucune"
			ton={
				jours >= reglages.delaiSansReponse
					? "erreur"
					: jours >= reglages.delaiRelance
						? "attention"
						: "neutre"
			}
		>
			{jours === 0 ? "Envoyée aujourd'hui" : `${jours} j sans réponse`}
		</Badge>
	);
}

// Candidatures restées trop longtemps sans réponse, sauf si une relance est déjà prévue.
export function SansReponse({ onErreur }: { onErreur: (m: string) => void }) {
	const candidatures = useRessource<Candidature>("/candidatures");
	const rappels = useRessource<Rappel>("/rappels");
	const entreprises = useRessource<Entreprise>("/entreprises").liste.data;
	const reglages = useReglages().data;
	if (!reglages || !rappels.liste.data) return null;
	const prevues = new Set(
		rappels.liste.data
			.filter((r) => r.statut === "a_faire")
			.map((r) => r.candidatureId),
	);
	const liste = (candidatures.liste.data ?? []).filter(
		(c) =>
			(joursSansReponse(c, aujourdhui()) ?? -1) >= reglages.delaiSansReponse &&
			!prevues.has(c.id),
	);
	if (!liste.length) return null;
	const agir = (p: Promise<unknown>) => p.catch((e) => onErreur(e.message));
	return (
		<section className={carte}>
			<h2>Silence depuis plus de {reglages.delaiSansReponse} jours</h2>
			<ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
				{liste.map((c) => (
					<li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
						<span className="flex min-w-0 grow basis-48 flex-col items-start gap-1">
							<Link to={`/candidatures/${c.id}`} className={lien}>
								{c.poste}
							</Link>
							<span className="flex flex-wrap items-center gap-2 text-sm">
								{entreprises?.find((e) => e.id === c.entrepriseId)?.nom}
								<Silence c={c} />
							</span>
						</span>
						<span className="flex flex-wrap gap-2">
							<button
								type="button"
								className={boutonSecondaire}
								onClick={() =>
									agir(
										rappels.creer({
											type: "relance",
											titre: `Relancer « ${c.poste} »`,
											date: aujourdhui(),
											candidatureId: c.id,
										}),
									)
								}
							>
								Relancer aujourd'hui
								<span className="sr-only"> : {c.poste}</span>
							</button>
							<button
								type="button"
								className={boutonTexte}
								onClick={() =>
									window.confirm(`Passer « ${c.poste} » à « Abandonnée » ?`) &&
									agir(candidatures.modifier(c.id, { statut: "abandonnee" }))
								}
							>
								Abandonner<span className="sr-only"> : {c.poste}</span>
							</button>
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}

export function PageRappels() {
	const rappels = useRessource<Rappel>("/rappels").liste.data;
	const liste = useRessource<Candidature>("/candidatures").liste.data;
	const reglages = useReglages().data;
	const [erreur, setErreur] = useState("");
	if (!rappels || !liste || !reglages) return <Chargement />;
	const auj = aujourdhui();
	const aFaire = rappels.filter((r) => r.statut === "a_faire");
	return (
		<>
			<EnTete
				titre="Rappels"
				description={
					<>
						{reglages.emailsRappel
							? "Un e-mail à 7 h (heure de Paris) récapitule vos rappels du jour et annonce vos entretiens la veille."
							: "Les e-mails de rappel sont désactivés."}{" "}
						<Link to="/parametres" className={lien}>
							Modifier
						</Link>
					</>
				}
				actions={
					<a
						href="/api/rappels/export.ics"
						download
						className={boutonSecondaire}
					>
						Exporter (.ics)
					</a>
				}
			/>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			<div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem] xl:grid-rows-[auto_1fr] xl:items-start xl:gap-6">
				<details className={`${carte} xl:col-start-2`}>
					<summary className="font-semibold">Ajouter un rappel</summary>
					<div className="mt-3">
						<NouveauRappel candidatures={liste} />
					</div>
				</details>
				<div className="flex min-w-0 flex-col gap-4 xl:col-start-1 xl:row-span-2 xl:row-start-1">
					<Agenda
						groupes={[
							["En retard", aFaire.filter((r) => r.date < auj)],
							["Aujourd'hui", aFaire.filter((r) => r.date === auj)],
							["À venir", aFaire.filter((r) => r.date > auj)],
						]}
						candidatures={liste}
						onErreur={setErreur}
					/>
					{aFaire.length === 0 && (
						<EtatVide titre="Aucun rappel à faire">
							Les relances sont proposées automatiquement une semaine après
							chaque envoi. Ajoutez un rappel pour un entretien ou une date
							limite.
						</EtatVide>
					)}
					<SansReponse onErreur={setErreur} />
					<details className={carte}>
						<summary className="font-semibold">Vue calendrier</summary>
						<div className="mt-4">
							<Calendrier rappels={rappels} aujourdhui={auj} />
						</div>
					</details>
					{rappels.some((r) => r.statut === "fait") && (
						<details className={carte}>
							<summary className="font-semibold">Rappels faits</summary>
							<ul className="mt-2">
								{rappels
									.filter((r) => r.statut === "fait")
									.map((r) => (
										<ElementRappel
											key={r.id}
											r={r}
											candidature={liste.find((c) => c.id === r.candidatureId)}
											onErreur={setErreur}
										/>
									))}
							</ul>
						</details>
					)}
				</div>
				<div className="xl:col-start-2 xl:row-start-2">
					<AbonnementAgenda />
				</div>
			</div>
		</>
	);
}

function AbonnementAgenda() {
	const id = useId();
	const qc = useQueryClient();
	const cle = ["/rappels/abonnement"];
	const adresse = useQuery({
		queryKey: cle,
		queryFn: () => api<{ adresse: string | null }>("/rappels/abonnement"),
	}).data?.adresse;
	const [message, setMessage] = useState("");
	const [erreur, setErreur] = useState("");

	async function agir(method: "POST" | "DELETE", fait: string) {
		setErreur("");
		setMessage("");
		try {
			await api("/rappels/abonnement", { method });
			await qc.invalidateQueries({ queryKey: cle });
			setMessage(fait);
		} catch (e) {
			setErreur((e as Error).message);
		}
	}

	return (
		<details className={carte}>
			<summary className="font-semibold">
				Voir mes rappels dans mon agenda
			</summary>
			<div className="mt-3 flex flex-col gap-3">
				<p className={`text-sm ${discret}`}>
					Abonnez Google Agenda, Outlook ou Calendrier à une adresse privée :
					vos rappels à faire y apparaissent et se mettent à jour tout seuls, au
					rythme choisi par votre agenda (parfois plusieurs heures). L'export
					.ics, lui, est une copie qui ne bouge plus.
				</p>
				{adresse === null && (
					<button
						type="button"
						className={`${boutonSecondaire} self-start`}
						onClick={() => agir("POST", "Adresse créée.")}
					>
						Créer mon adresse d'abonnement
					</button>
				)}
				{adresse && (
					<>
						<label htmlFor={id} className="font-medium">
							Votre adresse d'abonnement
						</label>
						<div className="flex flex-wrap gap-2">
							<input
								id={id}
								readOnly
								value={adresse}
								onFocus={(e) => e.target.select()}
								className={`${champ} min-w-0 grow text-sm`}
							/>
							<button
								type="button"
								className={boutonSecondaire}
								onClick={() =>
									navigator.clipboard.writeText(adresse).then(
										() => setMessage("Adresse copiée."),
										() =>
											setErreur("Copie impossible : sélectionnez l'adresse."),
									)
								}
							>
								Copier
							</button>
						</div>
						<p className={`text-sm ${discret}`}>
							Dans Google Agenda : « Autres agendas », puis « À partir de l'URL
							». Toute personne qui a cette adresse peut lire vos rappels : ne
							la partagez pas.
						</p>
						<div className="flex flex-wrap gap-2">
							<button
								type="button"
								className={boutonSecondaire}
								onClick={() =>
									window.confirm(
										"Changer d'adresse ? Les agendas déjà abonnés ne seront plus mis à jour.",
									) &&
									agir("POST", "Nouvelle adresse créée, l'ancienne est coupée.")
								}
							>
								Changer d'adresse
							</button>
							<button
								type="button"
								className={boutonSecondaire}
								onClick={() => agir("DELETE", "Abonnement désactivé.")}
							>
								Désactiver
							</button>
						</div>
					</>
				)}
				<p role="status" className="text-sm empty:hidden">
					{message}
				</p>
				{erreur && (
					<p role="alert" className={alerte}>
						{erreur}
					</p>
				)}
			</div>
		</details>
	);
}

export function RappelsCandidature({
	candidatureId,
	poste,
}: {
	candidatureId: string;
	poste: string;
}) {
	const rappels = useRessource<Rappel>("/rappels").liste.data ?? [];
	const [erreur, setErreur] = useState("");
	const siens = rappels.filter((r) => r.candidatureId === candidatureId);
	return (
		<section className={carte}>
			<h2>Rappels</h2>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
			{siens.length === 0 ? (
				<p className={`text-sm ${discret}`}>
					Aucun rappel pour cette candidature.
				</p>
			) : (
				<ul className="[&>li:first-child]:border-t-0">
					{siens.map((r) => (
						<ElementRappel key={r.id} r={r} onErreur={setErreur} />
					))}
				</ul>
			)}
			<details className="rounded-lg border border-dashed border-zinc-300 p-3 dark:border-zinc-700">
				<summary className="text-sm font-semibold">Ajouter un rappel</summary>
				<div className="mt-3">
					<NouveauRappel candidatureId={candidatureId} posteParDefaut={poste} />
				</div>
			</details>
		</section>
	);
}

export function PageParametres() {
	const reglages = useReglages().data;
	if (!reglages) return <Chargement gabarit="formulaire" />;
	return (
		<>
			<FormulaireReglages initial={reglages} />
			<AccordIa />
			<MesDonnees />
		</>
	);
}

function FormulaireReglages({ initial }: { initial: Reglages }) {
	const id = useId();
	const qc = useQueryClient();
	const [r, setR] = useState(initial);
	const [etat, setEtat] = useState<"" | "ok" | string>("");

	async function envoyer(e: FormEvent) {
		e.preventDefault();
		try {
			qc.setQueryData(
				["/reglages"],
				await api<Reglages>("/reglages", json("PUT", r)),
			);
			setEtat("ok");
		} catch (err) {
			setEtat((err as Error).message);
		}
	}

	return (
		<>
			<EnTete titre="Paramètres" />
			<form onSubmit={envoyer} className="flex flex-col gap-4">
				<fieldset className={`${carte} gap-3`}>
					<legend className="px-1 font-titre text-lg font-bold">Rappels</legend>
					<label htmlFor={`${id}-relance`} className="font-medium">
						Relance proposée combien de jours après l'envoi
					</label>
					<input
						id={`${id}-relance`}
						type="number"
						min={1}
						max={60}
						required
						value={r.delaiRelance}
						onChange={(e) =>
							setR({ ...r, delaiRelance: Number(e.target.value) })
						}
						className={champ}
					/>
					<label htmlFor={`${id}-sans`} className="font-medium">
						Signaler une candidature sans réponse après combien de jours
					</label>
					<input
						id={`${id}-sans`}
						type="number"
						min={7}
						max={120}
						required
						value={r.delaiSansReponse}
						onChange={(e) =>
							setR({ ...r, delaiSansReponse: Number(e.target.value) })
						}
						className={champ}
					/>
					<label className="flex items-center gap-2">
						<input
							type="checkbox"
							checked={r.emailsRappel}
							onChange={(e) => setR({ ...r, emailsRappel: e.target.checked })}
						/>
						Recevoir un e-mail le jour de mes rappels et la veille de mes
						entretiens (à 7 h, heure de Paris)
					</label>
				</fieldset>
				<button type="submit" className={bouton}>
					Enregistrer
				</button>
				{etat === "ok" && <p role="status">Paramètres enregistrés.</p>}
				{etat && etat !== "ok" && (
					<p role="alert" className={alerte}>
						{etat}
					</p>
				)}
			</form>
		</>
	);
}

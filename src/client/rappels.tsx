import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { Link } from "react-router";
import {
	ajouterJours,
	type Candidature,
	type Rappel,
	type Reglages,
	type TypeRappel,
	typesRappel,
} from "../shared/schemas";
import { api, json, useRessource } from "./api";
import { Calendrier } from "./calendrier";
import { MesDonnees } from "./compte";
import { AccordIa } from "./ia";
import {
	alerte,
	bouton,
	boutonSecondaire,
	Chargement,
	carte,
	champ,
	discret,
	EnTete,
	EtatVide,
	lien,
} from "./ui";

const aujourdhui = () => new Date().toLocaleDateString("sv-SE");
const dateFr = (iso: string) =>
	new Date(`${iso}T00:00`).toLocaleDateString("fr-FR", {
		weekday: "short",
		day: "numeric",
		month: "short",
	});

const quand = (r: Rappel) =>
	`${dateFr(r.date)}${r.heure ? ` à ${r.heure.replace(":", " h ")}` : ""}`;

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
}: {
	r: Rappel;
	candidature?: Candidature;
	onErreur: (m: string) => void;
}) {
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
		<li className="flex flex-wrap items-start gap-3 py-3 sm:flex-nowrap">
			<button
				type="button"
				aria-pressed={fait}
				onClick={() =>
					agir(modifier(r.id, { statut: fait ? "a_faire" : "fait" }))
				}
				className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors ${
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
			<div className="flex min-w-0 grow basis-[calc(100%-2rem)] flex-col gap-0.5 sm:basis-0">
				<span
					className={`font-medium ${fait ? `line-through ${discret}` : ""}`}
				>
					{r.titre}
				</span>
				<span className={`text-sm ${discret}`}>
					{typesRappel[r.type]} ·{" "}
					<span
						className={
							enRetard ? "font-medium text-rose-700 dark:text-rose-300" : ""
						}
					>
						{enRetard ? "en retard, " : ""}
						{quand(r)}
					</span>
				</span>
				{r.lieu && <Lieu lieu={r.lieu} />}
				{candidature && (
					<Link
						to={`/candidatures/${candidature.id}`}
						className={`text-sm ${lien}`}
					>
						{candidature.poste}
					</Link>
				)}
				{!fait && r.type === "entretien" && (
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
			<div className="ml-auto flex shrink-0 items-center gap-1">
				{!fait && (
					<details className="relative">
						<summary className={`${boutonSecondaire} list-none`}>
							Reporter<span className="sr-only"> : {r.titre}</span>
						</summary>
						<div className="absolute right-0 z-20 mt-1 flex w-64 flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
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
				<button
					type="button"
					className={`rounded-lg px-2 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800 ${discret}`}
					onClick={() =>
						window.confirm(`Supprimer le rappel « ${r.titre} » ?`) &&
						agir(supprimer(r.id))
					}
				>
					Supprimer<span className="sr-only"> : {r.titre}</span>
				</button>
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

function Section({
	titre,
	rappels,
	candidatures,
	onErreur,
}: {
	titre: string;
	rappels: Rappel[];
	candidatures: Candidature[];
	onErreur: (m: string) => void;
}) {
	if (!rappels.length) return null;
	return (
		<section className={carte}>
			<h2 className="flex items-baseline gap-2">
				{titre}
				<span className={`text-sm font-normal tabular-nums ${discret}`}>
					{rappels.length}
				</span>
			</h2>
			<ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
				{rappels.map((r) => (
					<ElementRappel
						key={r.id}
						r={r}
						candidature={candidatures.find((c) => c.id === r.candidatureId)}
						onErreur={onErreur}
					/>
				))}
			</ul>
		</section>
	);
}

export function PageRappels() {
	const rappels = useRessource<Rappel>("/rappels").liste.data;
	const candidatures = useRessource<Candidature>("/candidatures");
	const reglages = useReglages().data;
	const qc = useQueryClient();
	const [erreur, setErreur] = useState("");
	if (!rappels || !candidatures.liste.data || !reglages) return <Chargement />;
	const liste = candidatures.liste.data;
	const auj = aujourdhui();
	const aFaire = rappels.filter((r) => r.statut === "a_faire");
	const limite = ajouterJours(auj, -reglages.delaiSansReponse);
	const sansReponse = liste.filter(
		(c) => c.statut === "envoyee" && c.dateEnvoi && c.dateEnvoi <= limite,
	);
	const agir = (p: Promise<unknown>) => p.catch((e) => setErreur(e.message));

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
			<details className={carte}>
				<summary className="font-semibold">Ajouter un rappel</summary>
				<div className="mt-3">
					<NouveauRappel candidatures={liste} />
				</div>
			</details>
			<details className={carte}>
				<summary className="font-semibold">Vue calendrier</summary>
				<div className="mt-4">
					<Calendrier rappels={rappels} aujourdhui={auj} />
				</div>
			</details>
			<AbonnementAgenda />

			{sansReponse.length > 0 && (
				<section className={`${carte} border-amber-200 dark:border-amber-900`}>
					<h2>Sans réponse depuis plus de {reglages.delaiSansReponse} jours</h2>
					<p className={`text-sm ${discret}`}>
						Relancer ou abandonner : à vous de décider.
					</p>
					<ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
						{sansReponse.map((c) => (
							<li key={c.id} className="flex flex-col gap-2 py-3">
								<Link
									to={`/candidatures/${c.id}`}
									className="font-medium underline"
								>
									{c.poste}
								</Link>
								<span className={`text-sm ${discret}`}>
									Envoyée le{" "}
									{new Date(`${c.dateEnvoi}T00:00`).toLocaleDateString("fr-FR")}
								</span>
								<span className="flex flex-wrap gap-2">
									<button
										type="button"
										className={boutonSecondaire}
										onClick={() =>
											agir(
												api(
													"/rappels",
													json("POST", {
														type: "relance",
														titre: `Relancer « ${c.poste} »`,
														date: auj,
														candidatureId: c.id,
													}),
												).then(() => qc.invalidateQueries()),
											)
										}
									>
										Programmer une relance aujourd'hui
										<span className="sr-only"> : {c.poste}</span>
									</button>
									<button
										type="button"
										className={boutonSecondaire}
										onClick={() =>
											window.confirm(
												`Passer « ${c.poste} » à « Abandonnée » ?`,
											) &&
											agir(
												candidatures.modifier(c.id, { statut: "abandonnee" }),
											)
										}
									>
										Abandonner<span className="sr-only"> : {c.poste}</span>
									</button>
								</span>
							</li>
						))}
					</ul>
				</section>
			)}

			<Section
				titre="En retard"
				rappels={aFaire.filter((r) => r.date < auj)}
				candidatures={liste}
				onErreur={setErreur}
			/>
			<Section
				titre="Aujourd'hui"
				rappels={aFaire.filter((r) => r.date === auj)}
				candidatures={liste}
				onErreur={setErreur}
			/>
			<Section
				titre="À venir"
				rappels={aFaire.filter((r) => r.date > auj)}
				candidatures={liste}
				onErreur={setErreur}
			/>
			{aFaire.length === 0 && (
				<EtatVide titre="Aucun rappel à faire">
					Les relances sont proposées automatiquement une semaine après chaque
					envoi. Ajoutez un rappel pour un entretien ou une date limite.
				</EtatVide>
			)}
			{rappels.some((r) => r.statut === "fait") && (
				<details>
					<summary className="cursor-pointer font-semibold">
						Rappels faits
					</summary>
					<ul className="mt-2 flex flex-col gap-2">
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
				<ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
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
			<h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
			<form onSubmit={envoyer} className="flex flex-col gap-4">
				<fieldset className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
					<legend className="px-1 font-semibold">Rappels</legend>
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

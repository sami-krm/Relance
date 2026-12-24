import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useId, useState } from "react";
import { Link } from "react-router";
import {
	type ApercuEnvoi,
	type Candidature,
	type Document,
	type Envoi,
	type ModeEnvoi,
	modesEnvoi,
} from "../shared/schemas";
import { api, json, useRessource } from "./api";
import {
	alerte,
	bouton,
	boutonSecondaire,
	carte,
	champ,
	discret,
	IconeChamp,
	lien,
	Onglets,
} from "./ui";

const dateFr = (iso: string) =>
	iso ? new Date(`${iso}T00:00`).toLocaleDateString("fr-FR") : "";

// Le contenu d'un envoi, identique dans l'aperçu et dans ce qui est conservé.
function Detail({ e }: { e: Envoi }) {
	const lignes: [string, ReactNode][] = [
		["Entreprise", e.entreprise],
		["Poste", e.poste],
		["Mode d'envoi", modesEnvoi[e.mode]],
		[
			e.mode === "email" ? "Destinataire" : "Site destinataire",
			e.destinataire ||
				(e.mode === "email" ? "À saisir dans votre messagerie" : ""),
		],
		[
			"Lien de l'offre",
			e.lien && (
				<a
					key="lien"
					href={e.lien}
					target="_blank"
					rel="noreferrer"
					className="break-all underline"
				>
					{e.lien}
				</a>
			),
		],
		[
			"CV",
			e.cv
				? `${e.cv}${e.mode === "email" ? " (à joindre vous-même à l'e-mail)" : " (à déposer vous-même sur le site)"}`
				: "Aucun",
		],
		[
			"Lettre",
			e.lettre ? (
				<p key="l" className="whitespace-pre-line">
					{e.lettre}
				</p>
			) : (
				"Aucune"
			),
		],
		[
			"Réponses",
			e.reponses ? (
				<p key="r" className="whitespace-pre-line">
					{e.reponses}
				</p>
			) : (
				"Aucune"
			),
		],
		[
			"Coordonnées partagées",
			e.coordonnees.length ? (
				<ul key="c" className="list-disc pl-5">
					{e.coordonnees.map((c) => (
						<li key={c.libelle}>
							{c.libelle} : {c.valeur}
						</li>
					))}
				</ul>
			) : (
				"Aucune"
			),
		],
	];
	return (
		<dl className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
			{lignes.map(([k, v]) => (
				<div key={k} className="contents">
					<dt className={`flex items-center gap-1.5 ${discret} sm:pt-0 pt-2`}>
						<IconeChamp libelle={k} />
						{k}
					</dt>
					<dd>{v || "—"}</dd>
				</div>
			))}
		</dl>
	);
}

function Etape({
	n,
	titre,
	children,
}: {
	n: number;
	titre: string;
	children: ReactNode;
}) {
	return (
		<li className="flex gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
			<span
				aria-hidden="true"
				className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-700 text-xs font-bold text-white dark:bg-accent-300 dark:text-zinc-950"
			>
				{n}
			</span>
			<div className="flex min-w-0 grow flex-col gap-3">
				<h3 className="font-semibold">{titre}</h3>
				{children}
			</div>
		</li>
	);
}

// Candidature assistée : Relance prépare et montre tout, l'utilisateur envoie lui-même, puis le confirme.
export function PreparerEnvoi({
	c,
	onModifier,
	onEnvoyee,
}: {
	c: Candidature;
	onModifier: () => void;
	onEnvoyee: () => void;
}) {
	const id = useId();
	const qc = useQueryClient();
	const candidatures = useRessource<Candidature>("/candidatures");
	const docs = useRessource<Document>("/documents").liste.data ?? [];
	const [mode, setMode] = useState<ModeEnvoi>(c.lien ? "site" : "email");
	const [reponses, setReponses] = useState(c.reponsesFormulaire);
	const [ouvert, setOuvert] = useState(false);
	const [enCours, setEnCours] = useState(false);
	const [erreur, setErreur] = useState("");
	const brouillon = c.statut === "brouillon";
	const apercu = useQuery({
		queryKey: ["/candidatures", c.id, "envoi", mode],
		queryFn: () => api<ApercuEnvoi>(`/candidatures/${c.id}/envoi?mode=${mode}`),
		enabled: brouillon,
	});

	if (!brouillon)
		return c.envoi ? (
			<details className={carte}>
				<summary className="font-titre text-lg font-bold">
					Ce qui a été transmis le {dateFr(c.envoi.date)}
				</summary>
				<div className="mt-3">
					<Detail e={c.envoi} />
				</div>
			</details>
		) : null;

	async function agir(f: () => Promise<unknown>) {
		setEnCours(true);
		setErreur("");
		try {
			await f();
		} catch (e) {
			setErreur((e as Error).message);
		} finally {
			setEnCours(false);
		}
	}

	const garderReponses = async () => {
		if (reponses !== c.reponsesFormulaire)
			await candidatures.modifier(c.id, { reponsesFormulaire: reponses });
	};
	const confirmer = () =>
		agir(async () => {
			await garderReponses();
			await api(`/candidatures/${c.id}/envoi`, json("POST", { mode }));
			await qc.invalidateQueries();
			onEnvoyee();
		});

	const a = apercu.data;
	const cvs = docs.filter((d) => d.type === "cv");
	const mailto =
		a &&
		`mailto:${encodeURIComponent(a.destinataire)}?subject=${encodeURIComponent(
			`Candidature : ${a.poste}`,
		)}&body=${encodeURIComponent(
			[a.lettre, reponses].filter(Boolean).join("\n\n"),
		)}`;

	return (
		<section
			aria-labelledby={`${id}-titre`}
			className={`${carte} gap-4 border-accent-600 dark:border-accent-400`}
		>
			<h2 id={`${id}-titre`}>Envoyer ma candidature</h2>
			<ol className="flex flex-col gap-4">
				<Etape n={1} titre="Vérifiez vos documents">
					<div className="flex flex-col gap-1">
						<label htmlFor={`${id}-cv`} className="text-sm font-medium">
							CV
						</label>
						<select
							id={`${id}-cv`}
							className={champ}
							value={c.cvId ?? ""}
							disabled={enCours}
							onChange={(e) => {
								const cvId = e.target.value;
								agir(() => candidatures.modifier(c.id, { cvId }));
							}}
						>
							<option value="">Aucun CV</option>
							{cvs.map((cv) => (
								<option key={cv.id} value={cv.id}>
									{cv.nom}
								</option>
							))}
							{c.cvId && !cvs.some((cv) => cv.id === c.cvId) && (
								<option value={c.cvId}>CV masqué de vos documents</option>
							)}
						</select>
						{cvs.length === 0 && (
							<Link to="/documents" className={`self-start text-sm ${lien}`}>
								Importer un CV
							</Link>
						)}
					</div>
					<div className="flex flex-wrap items-center justify-between gap-2">
						<p className="text-sm">
							<span className="font-medium">Lettre : </span>
							{c.lettre ? "prête" : "aucune (facultatif)"}
						</p>
						<button
							type="button"
							className={boutonSecondaire}
							onClick={() =>
								agir(async () => {
									await garderReponses();
									onModifier();
								})
							}
						>
							{c.lettre ? "Modifier la lettre" : "Écrire une lettre"}
						</button>
					</div>
					<details className="text-sm">
						<summary className="font-medium">
							Réponses au formulaire (facultatif)
						</summary>
						<textarea
							aria-label="Réponses au formulaire"
							rows={4}
							maxLength={20000}
							className={`${champ} mt-2 w-full`}
							value={reponses}
							onChange={(e) => setReponses(e.target.value)}
							onBlur={() => garderReponses().catch((e) => setErreur(e.message))}
						/>
					</details>
					{a && (
						<details className="text-sm">
							<summary className="font-medium">
								Relire tout ce qui sera transmis
							</summary>
							<div className="mt-2">
								<Detail e={{ ...a, reponses }} />
							</div>
						</details>
					)}
					{!!a?.manquants.length && (
						<p className={`text-sm ${discret}`}>
							<strong>Il manque :</strong> {a.manquants.join(", ")}. Vous pouvez
							quand même envoyer.
						</p>
					)}
				</Etape>

				<Etape n={2} titre="Postulez">
					<Onglets
						legende="Comment postulez-vous ?"
						choix={[
							["site", "Sur le site"],
							["email", "Par e-mail"],
						]}
						valeur={mode}
						onChange={(m) => {
							setMode(m);
							setOuvert(false);
						}}
					/>
					{apercu.isError && (
						<p role="alert" className={alerte}>
							Impossible de préparer l'envoi. Rechargez la page.
						</p>
					)}
					{a?.bloquant ? (
						<>
							<p className="text-sm">{a.bloquant}</p>
							<button
								type="button"
								className={`${boutonSecondaire} self-start`}
								onClick={onModifier}
							>
								Ajouter le lien
							</button>
						</>
					) : (
						a && (
							<>
								<p className={`text-sm ${discret}`}>
									{mode === "email"
										? "Relance ouvre un message prêt dans votre messagerie. Joignez votre CV, puis envoyez-le."
										: `Relance ouvre ${a.destinataire} dans un nouvel onglet. Postulez-y avec votre CV et votre lettre.`}
								</p>
								<a
									href={mode === "email" ? mailto : a.lien}
									{...(mode === "site" && {
										target: "_blank",
										rel: "noreferrer",
									})}
									className={ouvert ? `${boutonSecondaire} self-start` : bouton}
									onClick={() => setOuvert(true)}
								>
									{mode === "email" ? "Ouvrir l'e-mail" : "Ouvrir l'offre"}
								</a>
							</>
						)
					)}
				</Etape>

				<Etape n={3} titre="Revenez ici et confirmez">
					<p className={`text-sm ${discret}`}>
						La candidature passe à « Envoyée » et Relance programme votre
						relance.
					</p>
					<button
						type="button"
						className={ouvert ? bouton : `${boutonSecondaire} self-start`}
						disabled={enCours || !a || !!a.bloquant}
						onClick={confirmer}
					>
						C'est envoyé
					</button>
				</Etape>
			</ol>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
		</section>
	);
}

import { useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useId, useState } from "react";
import { analyserCsv } from "../shared/importCsv";
import { IMPORT_PAR_LOT, type ResultatImport } from "../shared/schemas";
import { api, json } from "./api";
import { alerte, boutonSecondaire, champ, discret } from "./ui";

// Excel en français enregistre souvent en Windows-1252 : on y revient si le fichier n'est pas en UTF-8.
async function lireTexte(fichier: File) {
	const octets = await fichier.arrayBuffer();
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(octets);
	} catch {
		return new TextDecoder("windows-1252").decode(octets);
	}
}

function ImporterCandidatures() {
	const id = useId();
	const qc = useQueryClient();
	const [analyse, setAnalyse] = useState<ReturnType<typeof analyserCsv>>();
	const [enCours, setEnCours] = useState(false);
	const [bilan, setBilan] = useState("");
	const [erreur, setErreur] = useState("");

	async function choisir(e: ChangeEvent<HTMLInputElement>) {
		const fichier = e.target.files?.[0];
		setBilan("");
		setErreur("");
		setAnalyse(undefined);
		if (!fichier) return;
		if (fichier.size > 5 * 1024 * 1024)
			return setErreur("Fichier trop lourd : 5 Mo au plus.");
		try {
			setAnalyse(analyserCsv(await lireTexte(fichier)));
		} catch {
			setErreur("Ce fichier n'a pas pu être lu.");
		}
	}

	async function importer() {
		if (!analyse) return;
		setEnCours(true);
		setErreur("");
		let importees = 0;
		let dejaPresentes = 0;
		try {
			for (let i = 0; i < analyse.lignes.length; i += IMPORT_PAR_LOT) {
				const r = await api<ResultatImport>(
					"/compte/import",
					json("POST", {
						lignes: analyse.lignes.slice(i, i + IMPORT_PAR_LOT),
					}),
				);
				importees += r.importees;
				dejaPresentes += r.dejaPresentes;
			}
			setAnalyse(undefined);
			setBilan(
				`Candidatures importées : ${importees}. Déjà présentes, ignorées : ${dejaPresentes}.`,
			);
		} catch (e) {
			setErreur(
				`${(e as Error).message} Importées avant l'erreur : ${importees}. Vous pouvez recommencer, rien ne sera ajouté en double.`,
			);
		} finally {
			setEnCours(false);
			await qc.invalidateQueries();
		}
	}

	return (
		<>
			<h3 className="font-semibold">Importer des candidatures</h3>
			<p id={`${id}-aide`} className={`text-sm ${discret}`}>
				Un fichier CSV (enregistrez votre tableur au format CSV) avec au moins
				les colonnes Poste et Entreprise. Sont aussi reprises : Statut, Date
				d'envoi, Canal, Source, Lien, Étiquettes et Notes. Un export de Relance
				convient tel quel ; son contact et son CV ne sont pas repris. Aucune
				relance n'est programmée pour ces candidatures.
			</p>
			<label htmlFor={id} className="font-medium">
				Fichier CSV
			</label>
			<input
				id={id}
				type="file"
				accept=".csv,text/csv"
				aria-describedby={`${id}-aide`}
				onChange={choisir}
				disabled={enCours}
				className={`${champ} min-w-0 text-sm`}
			/>
			{analyse && (
				<div role="status" className="flex flex-col gap-2 text-sm">
					<p>
						Candidatures prêtes : {analyse.lignes.length}. Lignes écartées :{" "}
						{analyse.erreurs.length}.
					</p>
					{analyse.erreurs.length > 0 && (
						<ul className="list-disc pl-5">
							{analyse.erreurs.slice(0, 10).map((e) => (
								<li key={e}>{e}</li>
							))}
							{analyse.erreurs.length > 10 && (
								<li>Et {analyse.erreurs.length - 10} de plus.</li>
							)}
						</ul>
					)}
				</div>
			)}
			{analyse && analyse.lignes.length > 0 && (
				<button
					type="button"
					className={`${boutonSecondaire} self-start`}
					disabled={enCours}
					onClick={importer}
				>
					{enCours ? "Import…" : `Importer (${analyse.lignes.length})`}
				</button>
			)}
			{bilan && <p role="status">{bilan}</p>}
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
		</>
	);
}

export function MesDonnees() {
	const id = useId();
	const [confirmation, setConfirmation] = useState("");
	const [erreur, setErreur] = useState("");
	const [enCours, setEnCours] = useState(false);

	async function supprimer() {
		setEnCours(true);
		setErreur("");
		try {
			await api("/compte", json("DELETE", { confirmation }));
			window.location.assign("/?compte=supprime");
		} catch (e) {
			setErreur((e as Error).message);
			setEnCours(false);
		}
	}

	return (
		<>
			<section className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
				<h2 className="font-semibold">Mes données</h2>
				<p className={discret}>
					Le fichier CSV s'ouvre dans Excel, LibreOffice ou Google Sheets.
				</p>
				<a
					href="/api/compte/export.csv"
					download
					className={`${boutonSecondaire} self-start`}
				>
					Exporter mes candidatures (CSV)
				</a>
				<ImporterCandidatures />
			</section>
			<section className="flex flex-col gap-3 rounded-md border border-red-700 p-4 dark:border-red-400">
				<h2 className="font-semibold">Supprimer mon compte</h2>
				<p>
					Votre compte, votre profil, vos CV, lettres, entreprises, contacts,
					offres, candidatures et rappels sont effacés définitivement. Cette
					action ne peut pas être annulée : exportez d'abord vos candidatures si
					vous voulez les garder.
				</p>
				<label htmlFor={id} className="font-medium">
					Tapez SUPPRIMER pour confirmer
				</label>
				<input
					id={id}
					value={confirmation}
					onChange={(e) => setConfirmation(e.target.value)}
					autoComplete="off"
					className={champ}
				/>
				<button
					type="button"
					disabled={confirmation !== "SUPPRIMER" || enCours}
					onClick={supprimer}
					className="self-start rounded-md bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800 disabled:opacity-50"
				>
					{enCours ? "Suppression…" : "Supprimer définitivement mon compte"}
				</button>
				{erreur && (
					<p role="alert" className={alerte}>
						{erreur}
					</p>
				)}
			</section>
		</>
	);
}

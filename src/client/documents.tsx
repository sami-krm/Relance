import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { type Document, TAILLE_MAX_CV } from "../shared/schemas";
import { api, json } from "./api";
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
} from "./ui";

const libelles = {
	cv: "CV",
	lettre: "Lettre de motivation",
	reponse: "Réponse type",
};
const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR");

function useDocuments() {
	const qc = useQueryClient();
	const rafraichir = () => qc.invalidateQueries({ queryKey: ["documents"] });
	const modifier = useMutation({
		mutationFn: ({
			id,
			...corps
		}: {
			id: string;
			nom?: string;
			parDefaut?: true;
		}) => api(`/documents/${id}`, json("PATCH", corps)),
		onSuccess: rafraichir,
	});
	const supprimer = useMutation({
		mutationFn: (id: string) => api(`/documents/${id}`, { method: "DELETE" }),
		onSuccess: rafraichir,
	});
	return { rafraichir, modifier, supprimer };
}

export function PageDocuments() {
	const docs = useQuery({
		queryKey: ["documents"],
		queryFn: () => api<Document[]>("/documents"),
	});
	const { modifier, supprimer } = useDocuments();
	const erreur = modifier.error ?? supprimer.error;
	if (docs.isError)
		return (
			<p role="alert" className={alerte}>
				Impossible de charger les documents.
			</p>
		);
	if (!docs.data) return <Chargement />;
	const cvs = docs.data.filter((d) => d.type === "cv");
	const textes = docs.data.filter((d) => d.type !== "cv");

	const renommer = (d: Document) => {
		const nom = window.prompt("Nouveau nom", d.nom)?.trim();
		if (nom) modifier.mutate({ id: d.id, nom });
	};
	const effacer = (d: Document) => {
		if (window.confirm(`Supprimer « ${d.nom} » ? Cette action est définitive.`))
			supprimer.mutate(d.id);
	};

	return (
		<>
			<EnTete
				titre="Documents"
				description="Vos CV, conservés tels quels, et vos lettres et réponses types, réutilisables dans vos candidatures."
			/>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur.message}
				</p>
			)}

			<div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-6">
				<section
					aria-labelledby="titre-cv"
					className="flex min-w-0 flex-col gap-4"
				>
					<h2 id="titre-cv">CV</h2>
					<p className={`text-sm ${discret}`}>
						PDF ou document Word (DOCX) de 5 Mo au plus. Relance conserve votre
						fichier tel quel, ne le modifie jamais, et le propose dans vos
						candidatures.
					</p>
					{cvs.length > 0 && (
						<ul className="flex flex-col gap-2">
							{cvs.map((cv) => (
								<li key={cv.id} className={carte}>
									<span className="flex flex-wrap items-center gap-2 font-semibold">
										{cv.nom}
										{cv.parDefaut && (
											<Badge ton="info" icone="coche" taille="sm">
												Par défaut
											</Badge>
										)}
									</span>
									<span className={`text-sm ${discret}`}>
										{cv.format === "docx" ? "DOCX" : "PDF"},{" "}
										{Math.max(1, Math.round((cv.taille ?? 0) / 1024))} Ko,
										importé le {date(cv.createdAt)}
									</span>
									<span className="-mx-2 flex flex-wrap">
										<a
											href={`/api/documents/${cv.id}/fichier`}
											// Un DOCX se télécharge : pas d'onglet vide.
											{...(cv.format === "docx"
												? { download: "" }
												: { target: "_blank", rel: "noreferrer" })}
											className={boutonTexte}
										>
											{cv.format === "docx" ? "Télécharger" : "Aperçu"}
											<span className="sr-only"> {cv.nom}</span>
										</a>
										{!cv.parDefaut && (
											<button
												type="button"
												className={boutonTexte}
												onClick={() =>
													modifier.mutate({ id: cv.id, parDefaut: true })
												}
											>
												Choisir par défaut
												<span className="sr-only"> : {cv.nom}</span>
											</button>
										)}
										<button
											type="button"
											className={boutonTexte}
											onClick={() => renommer(cv)}
										>
											Renommer<span className="sr-only"> {cv.nom}</span>
										</button>
										<button
											type="button"
											className={boutonTexte}
											onClick={() => effacer(cv)}
										>
											Supprimer<span className="sr-only"> {cv.nom}</span>
										</button>
									</span>
								</li>
							))}
						</ul>
					)}
					<ImportCv />
				</section>

				<section
					aria-labelledby="titre-textes"
					className="flex min-w-0 flex-col gap-4"
				>
					<h2 id="titre-textes">Lettres et réponses types</h2>
					<p className={`text-sm ${discret}`}>
						Des textes à reprendre et à adapter dans vos candidatures. Les
						brouillons rédigés avec l'IA peuvent aussi être rangés ici.
					</p>
					<Textes textes={textes} effacer={effacer} />
				</section>
			</div>
		</>
	);
}

function ImportCv() {
	const { rafraichir } = useDocuments();
	const [nom, setNom] = useState("");
	const [erreur, setErreur] = useState("");
	const importer = useMutation({
		mutationFn: (fichier: File) =>
			api(`/documents/cv?nom=${encodeURIComponent(nom)}`, {
				method: "POST",
				// Le serveur vérifie le format dans le contenu ; l'en-tête n'est qu'indicatif.
				headers: {
					"content-type": fichier.type || "application/octet-stream",
				},
				body: fichier,
			}),
		onSuccess: rafraichir,
	});

	async function envoyer(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const formulaire = e.currentTarget;
		const fichier = new FormData(formulaire).get("fichier") as File;
		setErreur("");
		if (fichier.size > TAILLE_MAX_CV)
			return setErreur("Le fichier doit faire 5 Mo au plus.");
		try {
			await importer.mutateAsync(fichier);
			formulaire.reset();
			setNom("");
		} catch (err) {
			setErreur((err as Error).message);
		}
	}

	return (
		<form
			onSubmit={envoyer}
			className="flex flex-col gap-3 rounded-xl border border-dashed border-zinc-300 bg-white/60 p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-900/50"
		>
			<label htmlFor="nom-cv" className="text-sm font-medium">
				Nom du CV
			</label>
			<input
				id="nom-cv"
				required
				maxLength={120}
				placeholder="Par exemple : CV alternance développement web"
				value={nom}
				onChange={(e) => setNom(e.target.value)}
				className={champ}
			/>
			<label htmlFor="fichier-cv" className="text-sm font-medium">
				Fichier PDF ou DOCX
			</label>
			<input
				id="fichier-cv"
				name="fichier"
				type="file"
				accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx"
				required
				className={`text-sm ${discret} file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-zinc-300 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-zinc-800 hover:file:bg-zinc-50 dark:file:border-zinc-700 dark:file:bg-zinc-900 dark:file:text-zinc-100 dark:hover:file:bg-zinc-800`}
			/>
			<button type="submit" className={bouton} disabled={importer.isPending}>
				{importer.isPending ? "Import…" : "Importer le CV"}
			</button>
			{erreur && (
				<p role="alert" className={alerte}>
					{erreur}
				</p>
			)}
		</form>
	);
}

type Brouillon = {
	id: string;
	type: "lettre" | "reponse";
	nom: string;
	contenu: string;
};
const vide: Brouillon = { id: "", type: "lettre", nom: "", contenu: "" };

function Textes({
	textes,
	effacer,
}: {
	textes: Document[];
	effacer: (d: Document) => void;
}) {
	const { rafraichir } = useDocuments();
	const [brouillon, setBrouillon] = useState(vide);
	const enregistrer = useMutation({
		mutationFn: ({ id, type, nom, contenu }: Brouillon) =>
			id
				? api(`/documents/${id}`, json("PATCH", { nom, contenu }))
				: api("/documents", json("POST", { type, nom, contenu })),
		onSuccess: () => {
			setBrouillon(vide);
			rafraichir();
		},
	});
	const maj = (champs: Partial<Brouillon>) =>
		setBrouillon({ ...brouillon, ...champs });

	return (
		<>
			{textes.length > 0 && (
				<ul className="flex flex-col gap-2">
					{textes.map((t) => (
						<li key={t.id} className={carte}>
							<span className="font-semibold">{t.nom}</span>
							<span className={`text-sm ${discret}`}>
								{libelles[t.type]}, créé le {date(t.createdAt)}
							</span>
							<span className="-mx-2 flex flex-wrap">
								<button
									type="button"
									className={boutonTexte}
									onClick={() =>
										setBrouillon({
											id: t.id,
											type: t.type as Brouillon["type"],
											nom: t.nom,
											contenu: t.contenu ?? "",
										})
									}
								>
									Modifier<span className="sr-only"> {t.nom}</span>
								</button>
								<button
									type="button"
									className={boutonTexte}
									onClick={() => effacer(t)}
								>
									Supprimer<span className="sr-only"> {t.nom}</span>
								</button>
							</span>
						</li>
					))}
				</ul>
			)}
			<form
				onSubmit={(e) => {
					e.preventDefault();
					enregistrer.mutate(brouillon);
				}}
				className="flex flex-col gap-3 rounded-xl border border-dashed border-zinc-300 bg-white/60 p-4 sm:p-5 dark:border-zinc-700 dark:bg-zinc-900/50"
			>
				<h3 className="font-semibold">
					{brouillon.id ? `Modifier « ${brouillon.nom} »` : "Nouveau texte"}
				</h3>
				{!brouillon.id && (
					<>
						<label htmlFor="type-texte" className="text-sm font-medium">
							Type
						</label>
						<select
							id="type-texte"
							value={brouillon.type}
							onChange={(e) =>
								maj({ type: e.target.value as Brouillon["type"] })
							}
							className={champ}
						>
							<option value="lettre">{libelles.lettre}</option>
							<option value="reponse">{libelles.reponse}</option>
						</select>
					</>
				)}
				<label htmlFor="nom-texte" className="text-sm font-medium">
					Nom
				</label>
				<input
					id="nom-texte"
					required
					maxLength={120}
					value={brouillon.nom}
					onChange={(e) => maj({ nom: e.target.value })}
					className={champ}
				/>
				<label htmlFor="contenu-texte" className="text-sm font-medium">
					Texte
				</label>
				<textarea
					id="contenu-texte"
					rows={10}
					maxLength={20000}
					value={brouillon.contenu}
					onChange={(e) => maj({ contenu: e.target.value })}
					className={champ}
				/>
				<span className="flex gap-2">
					<button
						type="submit"
						className={bouton}
						disabled={enregistrer.isPending}
					>
						Enregistrer
					</button>
					{brouillon.id && (
						<button
							type="button"
							className={boutonSecondaire}
							onClick={() => setBrouillon(vide)}
						>
							Annuler
						</button>
					)}
				</span>
				{enregistrer.isError && (
					<p role="alert" className={alerte}>
						{enregistrer.error.message}
					</p>
				)}
			</form>
		</>
	);
}

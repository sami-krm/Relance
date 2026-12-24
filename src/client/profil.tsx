import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { analyserCv, type SuggestionsCv } from "../shared/cv";
import { type Document, type Profil, sectionsProfil } from "../shared/schemas";
import { api, json } from "./api";
import { authClient } from "./auth";
import { texteDuCv } from "./lectureCv";
import {
	alerte,
	bouton,
	boutonSecondaire,
	Chargement,
	champ,
	Deroulant,
	discret,
	EnTete,
	lien,
	succes,
} from "./ui";

const typesInput: Record<string, string> = {
	tel: "tel",
	url: "url",
	date: "date",
};

export function PageProfil() {
	const profil = useQuery({
		queryKey: ["profil"],
		queryFn: () => api<Profil>("/profil"),
	});
	const session = authClient.useSession();
	if (profil.isError)
		return (
			<p role="alert" className={alerte}>
				Impossible de charger le profil.
			</p>
		);
	if (!profil.data) return <Chargement gabarit="formulaire" />;
	return (
		<FormulaireProfil
			initial={profil.data}
			email={session.data?.user.email ?? ""}
		/>
	);
}

function CasePartage({
	libelle,
	coche,
	basculer,
}: {
	libelle: string;
	coche: boolean;
	basculer: () => void;
}) {
	return (
		<label className={`flex items-center gap-2 text-sm ${discret}`}>
			<input type="checkbox" checked={coche} onChange={basculer} />
			Utilisable dans mes candidatures
			<span className="sr-only"> ({libelle})</span>
		</label>
	);
}

function FormulaireProfil({
	initial,
	email,
}: {
	initial: Profil;
	email: string;
}) {
	const qc = useQueryClient();
	const [valeurs, setValeurs] = useState(initial.valeurs);
	const [partages, setPartages] = useState(new Set(initial.partages));
	const enregistrer = useMutation({
		mutationFn: () =>
			api<Profil>("/profil", json("PUT", { valeurs, partages: [...partages] })),
		onSuccess: (p) => qc.setQueryData(["profil"], p),
	});
	const invalides = new Set(
		(enregistrer.error as { champs?: string[] } | null)?.champs ?? [],
	);
	const basculer = (cle: string) =>
		setPartages((avant) => {
			const apres = new Set(avant);
			if (!apres.delete(cle)) apres.add(cle);
			return apres;
		});

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault();
				enregistrer.mutate();
			}}
			className="flex flex-col gap-6"
		>
			<EnTete
				titre="Profil"
				description="Tous les champs sont facultatifs. Seules les informations cochées « Utilisable dans mes candidatures » sont reprises : dans l'aperçu d'envoi, et dans les brouillons de l'IA si vous l'avez accepté."
			/>
			<RemplirDepuisCv
				valeurs={valeurs}
				onAppliquer={(v) => setValeurs({ ...valeurs, ...v })}
			/>

			{sectionsProfil.map((section, i) => (
				<fieldset
					key={section.titre}
					className="grid items-start gap-x-5 gap-y-5 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900"
				>
					<legend className="px-1 font-titre text-lg font-bold">
						{section.titre}
					</legend>
					{i === 0 && (
						<div className="flex flex-col gap-1 sm:col-span-2">
							<p className="text-sm font-medium">Adresse e-mail</p>
							<p>{email}</p>
							<CasePartage
								libelle="Adresse e-mail"
								coche={partages.has("email")}
								basculer={() => basculer("email")}
							/>
						</div>
					)}
					{section.champs.map((c) => {
						const commun = {
							id: `champ-${c.cle}`,
							value: valeurs[c.cle] ?? "",
							"aria-invalid": invalides.has(c.cle) || undefined,
							className: champ,
							onChange: (
								e: React.ChangeEvent<
									HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
								>,
							) => setValeurs({ ...valeurs, [c.cle]: e.target.value }),
						};
						return (
							<div
								key={c.cle}
								className={`flex min-w-0 flex-col gap-1.5 ${c.type === "long" ? "sm:col-span-2" : ""}`}
							>
								<label htmlFor={commun.id} className="text-sm font-medium">
									{c.libelle}
								</label>
								{c.type === "long" ? (
									<textarea rows={5} maxLength={5000} {...commun} />
								) : c.type === "choix" ? (
									<select {...commun}>
										<option value="">—</option>
										{c.options?.map((o) => (
											<option key={o}>{o}</option>
										))}
									</select>
								) : c.type === "nombre" ? (
									<input inputMode="numeric" pattern="\d{0,4}" {...commun} />
								) : (
									<input
										type={typesInput[c.type ?? ""] ?? "text"}
										maxLength={c.type === "url" ? 300 : 200}
										{...commun}
									/>
								)}
								<CasePartage
									libelle={c.libelle}
									coche={partages.has(c.cle)}
									basculer={() => basculer(c.cle)}
								/>
							</div>
						);
					})}
				</fieldset>
			))}

			{/* Toujours à portée, sans descendre tout le formulaire. */}
			<div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3 sm:-mx-6 sm:px-6 lg:bottom-0 lg:mx-0 lg:px-0 dark:border-zinc-800 dark:bg-zinc-950">
				<button
					type="submit"
					className={bouton}
					disabled={enregistrer.isPending}
				>
					{enregistrer.isPending ? "Enregistrement…" : "Enregistrer le profil"}
				</button>
				{enregistrer.isSuccess && (
					<p role="status" className="text-sm">
						Profil enregistré.
					</p>
				)}
				{enregistrer.isError && (
					<p role="alert" className={alerte}>
						{enregistrer.error.message}{" "}
						{sectionsProfil
							.flatMap((s) => s.champs)
							.filter((c) => invalides.has(c.cle))
							.map((c) => c.libelle)
							.join(", ")}
					</p>
				)}
			</div>
		</form>
	);
}

const libelles: Record<string, string> = Object.fromEntries(
	sectionsProfil.flatMap((sec) => sec.champs.map((c) => [c.cle, c.libelle])),
);

// Préremplit le profil depuis un CV importé. La lecture se fait dans le navigateur : le CV n'est envoyé nulle part.
function RemplirDepuisCv({
	valeurs,
	onAppliquer,
}: {
	valeurs: Record<string, string | undefined>;
	onAppliquer: (v: Record<string, string>) => void;
}) {
	const docs = useQuery({
		queryKey: ["documents"],
		queryFn: () => api<Document[]>("/documents"),
	});
	const cvs = (docs.data ?? []).filter((d) => d.type === "cv");
	const [cvId, setCvId] = useState("");
	const [suggestions, setSuggestions] = useState<SuggestionsCv>();
	const [choix, setChoix] = useState<Set<string>>(new Set());
	const [etat, setEtat] = useState<"" | "lecture" | "applique">("");
	const [erreur, setErreur] = useState("");
	const choisi =
		cvs.find((c) => c.id === cvId) ?? cvs.find((c) => c.parDefaut) ?? cvs[0];

	async function lire() {
		if (!choisi) return;
		setEtat("lecture");
		setErreur("");
		setSuggestions(undefined);
		try {
			const trouve = analyserCv(
				await texteDuCv(choisi.id, choisi.format === "docx" ? "docx" : "pdf"),
			);
			if (!Object.keys(trouve).length)
				setErreur(
					"Aucune information lisible dans ce CV (un PDF scanné en image ne contient pas de texte).",
				);
			setSuggestions(trouve);
			// Cochées d'office : seulement les champs encore vides.
			setChoix(new Set(Object.keys(trouve).filter((k) => !valeurs[k]?.trim())));
		} catch (e) {
			setErreur((e as Error).message);
		} finally {
			setEtat("");
		}
	}

	return (
		<Deroulant
			titre="Remplir depuis mon CV"
			aide="Relance lit votre CV sur cet appareil et vous propose des valeurs à vérifier."
		>
			{cvs.length === 0 ? (
				<p className={`text-sm ${discret}`}>
					Importez d'abord votre CV dans vos{" "}
					<a href="/documents" className={lien}>
						documents
					</a>
					.
				</p>
			) : (
				<div className="flex flex-col gap-4">
					<div className="flex flex-wrap items-end gap-2">
						<label className="flex flex-col gap-1.5 text-sm font-medium">
							CV à lire
							<select
								value={choisi?.id ?? ""}
								onChange={(e) => setCvId(e.target.value)}
								className={champ}
							>
								{cvs.map((c) => (
									<option key={c.id} value={c.id}>
										{c.nom}
									</option>
								))}
							</select>
						</label>
						<button
							type="button"
							className={boutonSecondaire}
							onClick={lire}
							disabled={etat === "lecture"}
						>
							{etat === "lecture" ? "Lecture…" : "Lire le CV"}
						</button>
					</div>
					<p className={`text-xs ${discret}`}>
						Le CV est lu dans votre navigateur et n'est envoyé à aucun service.
					</p>
					{erreur && (
						<p role="alert" className={alerte}>
							{erreur}
						</p>
					)}
					{suggestions && Object.keys(suggestions).length > 0 && (
						<fieldset className="flex flex-col gap-2">
							<legend className="mb-2 text-sm font-medium">
								Informations trouvées : cochez celles à reprendre
							</legend>
							{Object.entries(suggestions).map(([cle, val]) => (
								<label
									key={cle}
									className="flex items-start gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-700"
								>
									<input
										type="checkbox"
										className="mt-1"
										checked={choix.has(cle)}
										onChange={() =>
											setChoix((avant) => {
												const apres = new Set(avant);
												if (!apres.delete(cle)) apres.add(cle);
												return apres;
											})
										}
									/>
									<span className="flex min-w-0 flex-col text-sm">
										<span className="font-medium">{libelles[cle] ?? cle}</span>
										<span className="break-words">{val}</span>
										{valeurs[cle]?.trim() && (
											<span className={`text-xs ${discret}`}>
												Actuellement : {valeurs[cle]}
											</span>
										)}
									</span>
								</label>
							))}
							<button
								type="button"
								className={`${bouton} mt-2`}
								disabled={choix.size === 0}
								onClick={() => {
									onAppliquer(
										Object.fromEntries(
											Object.entries(suggestions).filter(([k]) => choix.has(k)),
										) as Record<string, string>,
									);
									setEtat("applique");
									setSuggestions(undefined);
								}}
							>
								Reprendre la sélection
							</button>
						</fieldset>
					)}
					{etat === "applique" && (
						<p role="status" className={succes}>
							Champs remplis. Vérifiez-les, puis enregistrez le profil en bas de
							la page.
						</p>
					)}
				</div>
			)}
		</Deroulant>
	);
}

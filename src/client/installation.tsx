// Invite, une seule fois après la connexion, à installer Relance comme une application.
// Chrome, Edge et Android proposent l'installation ; iPhone et Safari Mac reçoivent la marche à suivre.
import { useEffect, useState } from "react";
import { bouton, boutonSecondaire, discret } from "./ui";

type InviteNavigateur = Event & {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const CLE = "relance-installation";

// L'événement arrive parfois avant l'affichage de l'espace connecté : on le garde dès le chargement.
let invite: InviteNavigateur | null = null;
const abonnes = new Set<() => void>();
if (typeof window !== "undefined") {
	window.addEventListener("beforeinstallprompt", (e) => {
		e.preventDefault();
		invite = e as InviteNavigateur;
		for (const f of abonnes) f();
	});
	window.addEventListener("appinstalled", () => {
		invite = null;
		try {
			localStorage.setItem(CLE, "installee");
		} catch {}
		for (const f of abonnes) f();
	});
}

function dejaVue() {
	try {
		return localStorage.getItem(CLE) !== null;
	} catch {
		return true;
	}
}

function installee() {
	return (
		matchMedia("(display-mode: standalone)").matches ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true
	);
}

// Sans invitation du navigateur, seuls iPhone/iPad et Safari Mac savent installer à la main.
function consigne() {
	const ua = navigator.userAgent;
	const ios =
		/iPhone|iPad|iPod/.test(ua) ||
		(/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
	if (ios) return "Touchez le bouton Partager, puis « Sur l'écran d'accueil ».";
	if (/Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox|OPR/.test(ua))
		return "Dans Safari, ouvrez le menu Fichier, puis « Ajouter au Dock ».";
	return null;
}

export function InviteInstallation() {
	const [, rafraichir] = useState(0);
	const [fermee, setFermee] = useState(() => dejaVue() || installee());
	useEffect(() => {
		const f = () => rafraichir((n) => n + 1);
		abonnes.add(f);
		return () => {
			abonnes.delete(f);
		};
	}, []);
	if (fermee) return null;
	const texte = invite ? null : consigne();
	if (!invite && !texte) return null;

	const fermer = () => {
		try {
			localStorage.setItem(CLE, "vue");
		} catch {}
		setFermee(true);
	};
	const installer = async () => {
		if (!invite) return;
		await invite.prompt();
		await invite.userChoice;
		invite = null;
		fermer();
	};

	return (
		<section
			aria-labelledby="titre-installation"
			className="fixed inset-x-4 bottom-4 z-40 flex flex-col gap-3 rounded-2xl border border-zinc-950/[0.08] bg-white/90 p-4 shadow-lg backdrop-blur-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-96 dark:border-white/[0.08] dark:bg-[rgba(15,15,15,0.9)]"
		>
			<div className="flex items-start gap-3">
				<img
					src="/icone-192.png"
					alt=""
					className="size-10 shrink-0 rounded-[22%]"
				/>
				<div className="flex flex-col gap-1">
					<h2 id="titre-installation" className="text-base font-semibold">
						Installez Relance
					</h2>
					<p className={`text-sm ${discret}`}>
						Ouvrez vos candidatures en un clic, comme une application.
						{texte && ` ${texte}`}
					</p>
				</div>
			</div>
			<div className="flex justify-end gap-2">
				<button type="button" onClick={fermer} className={boutonSecondaire}>
					{invite ? "Plus tard" : "Compris"}
				</button>
				{invite && (
					<button type="button" onClick={installer} className={bouton}>
						Installer
					</button>
				)}
			</div>
		</section>
	);
}

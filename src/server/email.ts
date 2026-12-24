import { env } from "cloudflare:workers";

const expediteur = { name: "Relance", email: "relance@skrim.dev" };

export async function sendEmail(mail: {
	to: string;
	subject: string;
	text: string;
	// Candidature envoyée pour un utilisateur : son nom s'affiche et les réponses lui reviennent.
	de?: { nom: string; email: string };
	piece?: { nom: string; octets: ArrayBuffer };
}) {
	// shortcut: en local sans clé Brevo, l'e-mail s'affiche dans le terminal ; mettre BREVO_API_KEY dans .dev.vars pour un vrai envoi.
	if (
		!env.BREVO_API_KEY &&
		env.BETTER_AUTH_URL.startsWith("http://localhost")
	) {
		console.info(
			`[dev] E-mail pour ${mail.to} :\n${mail.text}${mail.piece ? `\n[pièce jointe : ${mail.piece.nom}]` : ""}`,
		);
		return;
	}
	const res = await fetch("https://api.brevo.com/v3/smtp/email", {
		method: "POST",
		headers: {
			"api-key": env.BREVO_API_KEY,
			"content-type": "application/json",
			accept: "application/json",
		},
		body: JSON.stringify({
			sender: mail.de
				? { ...expediteur, name: `${mail.de.nom} (via Relance)` }
				: expediteur,
			replyTo: mail.de && { name: mail.de.nom, email: mail.de.email },
			to: [{ email: mail.to }],
			subject: mail.subject,
			// Texte seul : sans HTML, Brevo n'ajoute ni pixel d'ouverture ni lien de suivi des clics.
			textContent: mail.text,
			attachment: mail.piece && [
				{
					name: mail.piece.nom,
					content: new Uint8Array(mail.piece.octets).toBase64(),
				},
			],
		}),
	});
	if (!res.ok) {
		console.error("Brevo a refusé l'envoi", res.status, await res.text());
		throw new Error("Envoi de l'e-mail impossible");
	}
}

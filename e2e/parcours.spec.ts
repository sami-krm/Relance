import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Sans clé Brevo, le serveur écrit l'e-mail de connexion dans son journal.
const lienPour = (email: string) =>
	readFileSync(".wrangler/e2e/serveur.log", "utf8")
		.split(`E-mail pour ${email}`)[1]
		?.match(/http:\/\/localhost:5173\/connexion\/lien\?token=\w+/)?.[0];

test("connexion, candidature envoyée, relance programmée puis faite", async ({
	page,
}) => {
	const erreurs: string[] = [];
	page.on("pageerror", (e) => erreurs.push(e.message));

	const email = `e2e-${Date.now()}@exemple.test`;
	await page.goto("/connexion");
	await page.getByLabel("Adresse e-mail").fill(email);
	await page.getByRole("button", { name: "Recevoir le lien" }).click();
	await expect(page.getByText("Vérifiez vos e-mails")).toBeVisible();
	await expect.poll(() => lienPour(email)).toBeTruthy();
	await page.goto(lienPour(email) as string);
	await page.getByRole("button", { name: "Me connecter" }).click();
	await expect(
		page.getByRole("heading", { name: "Bienvenue sur Relance" }),
	).toBeVisible();

	await page.goto("/entreprises");
	await page.getByText("Ajouter une entreprise").first().click();
	await page.getByLabel(/^Nom/).first().fill("Atelier inventé");
	await page.getByRole("button", { name: "Ajouter", exact: true }).click();
	await expect(
		page.getByRole("link", { name: "Atelier inventé" }),
	).toBeVisible();

	await page.goto("/candidatures/nouvelle");
	await page.getByLabel("Candidature spontanée").check();
	await page.getByLabel("Entreprise", { exact: true }).selectOption({
		label: "Atelier inventé",
	});
	await page.getByLabel("Intitulé du poste").fill("Alternance dev web");
	await page.getByRole("button", { name: "Créer la candidature" }).click();
	await expect(page).toHaveURL(/\/candidatures\/[0-9a-f-]{36}$/);

	// Brouillon : le guide d'envoi est ouvert, et rien n'est marqué « Envoyée » avant la confirmation.
	await page.getByRole("button", { name: "Mon e-mail" }).click();
	await expect(
		page.getByRole("link", { name: "Ouvrir l'e-mail" }),
	).toHaveAttribute("href", /^mailto:/);
	await page.getByRole("button", { name: "C'est envoyé" }).click();
	await expect(page.getByText("Candidature envoyée.")).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Envoyée", exact: true }),
	).toHaveAttribute("aria-current", "step");

	// La relance est programmée toute seule, puis on la marque faite.
	await page.goto("/rappels");
	const relance = "Relancer « Alternance dev web »";
	await page
		.getByRole("button", { name: `Marquer comme fait : ${relance}` })
		.click();
	await expect(page.getByText("Aucun rappel à faire")).toBeVisible();

	await page.goto("/tableau");
	await expect(
		page.getByRole("heading", { name: "Ce qui obtient des réponses" }),
	).toBeVisible();
	expect(erreurs).toEqual([]);
});

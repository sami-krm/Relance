import { defineConfig } from "@playwright/test";

// Parcours complet dans un vrai Chrome, sur un serveur et une base à part (.wrangler/e2e).
// Port 5173 : c'est l'adresse attendue par la connexion, donc fermer « npm run dev » avant.
export default defineConfig({
	testDir: "e2e",
	outputDir: ".wrangler/e2e-resultats",
	workers: 1,
	forbidOnly: !!process.env.CI,
	use: {
		baseURL: "http://localhost:5173",
		channel: "chrome",
		locale: "fr-FR",
		timezoneId: "Europe/Paris",
		screenshot: "only-on-failure",
	},
	webServer: {
		command:
			"mkdir -p .wrangler/e2e && npx wrangler d1 migrations apply DB --local --persist-to .wrangler/e2e && npx vite --config vite.e2e.config.ts --port 5173 --strictPort > .wrangler/e2e/serveur.log 2>&1",
		env: { CI: "1" },
		url: "http://localhost:5173",
		reuseExistingServer: false,
		timeout: 120_000,
	},
});

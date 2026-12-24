import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Comme vite.config.ts, avec une base à part et sans aucun service distant.
export default defineConfig({
	plugins: [
		react(),
		tailwindcss(),
		cloudflare({
			persistState: { path: ".wrangler/e2e" },
			remoteBindings: false,
			config: {
				vars: {
					BETTER_AUTH_URL: "http://localhost:5173",
					BETTER_AUTH_SECRET: "secret-de-test-uniquement-pour-playwright-0",
				},
			},
		}),
	],
});

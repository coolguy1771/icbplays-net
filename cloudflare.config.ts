import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "icbplays-net",
		compatibilityDate: "2026-12-14",
		// Static assets only. Security and cache headers live in public/_headers.
		// Unknown paths get the styled 404.html with a real 404 status.
		assets: {
			notFoundHandling: "404-page",
		},
		observability: {
			enabled: true,
			logs: { enabled: true },
			traces: { enabled: true },
		},
		// Requires the icbplays.net zone to be on the same Cloudflare account.
		domains: ["icbplays.net", "www.icbplays.net"],
		// Also serve on icbplays-net.<subdomain>.workers.dev. This defaults to
		// false once `domains` is set, but the domains can't serve until the
		// zone's nameservers move from Route 53 to Cloudflare.
		workersDev: true,
	},
});

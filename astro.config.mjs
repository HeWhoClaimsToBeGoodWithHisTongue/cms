// @ts-check
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, envField } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	output: 'server',
	adapter: cloudflare({
		// Photos come from R2 and are served as-is; no Cloudflare Images binding needed.
		imageService: 'passthrough',
	}),
	integrations: [react()],
	devToolbar: { enabled: false },
	env: {
		schema: {
			// ISO 4217 code used to show money (date spend). Set at build time.
			PUBLIC_CURRENCY: envField.string({ context: 'client', access: 'public', default: 'USD' }),
		},
	},
	security: {
		checkOrigin: true,
	},
	vite: {
		plugins: [tailwindcss()],
	},
});

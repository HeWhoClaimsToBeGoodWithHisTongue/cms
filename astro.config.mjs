// @ts-check
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	output: 'server',
	adapter: cloudflare({
		// Photos come from R2 and are served as-is; no Cloudflare Images binding needed.
		imageService: 'passthrough',
	}),
	integrations: [react()],
	devToolbar: { enabled: false },
	security: {
		checkOrigin: true,
	},
	vite: {
		plugins: [tailwindcss()],
	},
});

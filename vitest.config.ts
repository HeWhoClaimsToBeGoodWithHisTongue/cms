import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit tests for the pure modules (matching, geo maths, schedule windows, Google parsing).
export default defineConfig({
	resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
	test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});

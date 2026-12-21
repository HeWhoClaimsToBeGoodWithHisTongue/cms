import { bindings, defineConfig, exports, triggers } from 'cf/config';
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' };

/**
 * Local D1 state is keyed by database ID, and `cf d1 migrations apply --local` needs one.
 * Outside production we pin a fixed placeholder.
 */
export const LOCAL_D1_ID = '00000000-0000-4000-8000-00000000d1d1';

/**
 * The deployed Worker's existing resources. Production binds to them by ID so a deploy
 * attaches to the live database and namespaces; by name alone, it could provision new,
 * empty ones (and Workers Builds refuses a deploy whose bindings differ from the live Worker's).
 */
export const PRODUCTION = {
	worker: 'cms',
	d1: '92d36904-a289-4d2e-bb37-0737acf7047a',
	sessionKv: 'd42fe2c2ad484a27ac0a30136e05c4c1',
	cacheKv: '283fae76d0244c9fb2971ed63de2919d',
} as const;

export default defineConfig((ctx) => ({
	worker: {
		// Workers Builds deploys the Worker by this name; it must match the one in the dashboard.
		name: PRODUCTION.worker,
		compatibilityDate: '2026-12-10',
		compatibilityFlags: ['global_fetch_strictly_public'],
		entrypoint,
		env: {
			ASSETS: bindings.assets(),
			// Relational data: people, dates, reminders.
			DB: bindings.d1(ctx.mode === 'production' ? { id: PRODUCTION.d1 } : { name: 'pioneer-cms', id: LOCAL_D1_ID }),
			// Profile photos.
			MEDIA: bindings.r2({ name: 'pioneer-cms-media' }),
			// Astro sessions (the adapter looks for a KV binding named SESSION).
			SESSION: bindings.kv(ctx.mode === 'production' ? { id: PRODUCTION.sessionKv } : {}),
			// Stats cache, login rate limiting, and one-time WebSocket tickets.
			CACHE: bindings.kv(ctx.mode === 'production' ? { id: PRODUCTION.cacheKv } : {}),
			// The passphrase used to sign in. Set it in .dev.vars locally.
			APP_PASSWORD: bindings.secret(),
			// Google Maps Platform key (Places API (New) + Routes API). Optional: without it,
			// places are typed or pinned by hand and travel times are rough estimates.
			MAPS_API_KEY: bindings.secret(),
		},
		exports: {
			// Schedules reminder alarms and fans live updates out to open tabs.
			ReminderHub: exports.durableObject({ storage: 'sqlite' }),
		},
		// Safety net: re-arm the reminder alarm in case it was ever dropped.
		triggers: [triggers.scheduled({ schedule: '*/30 * * * *' })],
		observability: {
			enabled: true,
		},
	},
}));

import { env as workerEnv } from 'cloudflare:workers';
import type { HubEvent, Scope } from './hub';

const TICKET_TTL_SECONDS = 60; // KV's minimum expiration.

/** Issues a single-use ticket that lets this session open the live WebSocket. */
export async function issueLiveTicket(env: Env = workerEnv): Promise<string> {
	const ticket = crypto.randomUUID();
	await env.CACHE.put(`ticket:${ticket}`, '1', { expirationTtl: TICKET_TTL_SECONDS });
	return ticket;
}

export async function redeemLiveTicket(env: Env, ticket: string | null): Promise<boolean> {
	if (!ticket || !/^[0-9a-f-]{36}$/.test(ticket)) return false;
	const key = `ticket:${ticket}`;
	if ((await env.CACHE.get(key)) == null) return false;
	await env.CACHE.delete(key);
	return true;
}

export function hub(ctx: ExecutionContext) {
	return ctx.exports.ReminderHub.getByName('owner');
}

/**
 * Tells open tabs which caches went stale, and drops the cached stats.
 * Pass `reschedule` when reminders may have changed so the alarm moves too.
 */
export async function publish(ctx: ExecutionContext, scopes: Scope[], opts: { reschedule?: boolean } = {}) {
	const stub = hub(ctx);
	const work = [
		stub.broadcast({ type: 'changed', scopes: [...scopes, 'stats'] } satisfies HubEvent),
		invalidateStats(),
		opts.reschedule ? stub.reschedule() : null,
	];
	await Promise.all(work);
}

// Stats are cached in KV for a few minutes, keyed by timezone offset.
const STATS_VERSION_KEY = 'stats:version';
/** Bump when the Stats shape changes, so a deploy never serves an entry cached by the old code. */
const STATS_SHAPE = 2;

async function statsVersion() {
	return (await workerEnv.CACHE.get(STATS_VERSION_KEY)) ?? '0';
}

export async function readCachedStats<T>(tz: number): Promise<T | null> {
	return workerEnv.CACHE.get<T>(`stats:${STATS_SHAPE}:${await statsVersion()}:${tz}`, 'json');
}

export async function writeCachedStats(tz: number, value: unknown) {
	await workerEnv.CACHE.put(`stats:${STATS_SHAPE}:${await statsVersion()}:${tz}`, JSON.stringify(value), {
		expirationTtl: 300,
	});
}

/** Bumping the version orphans every cached entry at once (they expire on their own). */
async function invalidateStats() {
	await workerEnv.CACHE.put(STATS_VERSION_KEY, String(Date.now()));
}

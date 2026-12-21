import { env } from 'cloudflare:workers';

const MAX_ATTEMPTS = 8;
const WINDOW_SECONDS = 15 * 60;

async function digest(value: string) {
	return crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
}

/** Constant-time passphrase check (hashing first makes the lengths equal). */
export async function passwordMatches(candidate: string): Promise<boolean> {
	const expected = env.APP_PASSWORD;
	if (!expected) return false;
	const [a, b] = await Promise.all([digest(candidate), digest(expected)]).then((d) => d.map((x) => new Uint8Array(x)));
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
	return diff === 0;
}

export function passwordConfigured() {
	return Boolean(env.APP_PASSWORD);
}

/** Fixed-window login throttle per client address, kept in KV. */
export async function loginThrottle(ip: string) {
	const key = `login:${ip}`;
	const attempts = Number((await env.CACHE.get(key)) ?? 0);
	return {
		blocked: attempts >= MAX_ATTEMPTS,
		async fail() {
			await env.CACHE.put(key, String(attempts + 1), { expirationTtl: WINDOW_SECONDS });
		},
		async reset() {
			await env.CACHE.delete(key);
		},
	};
}

/** Only allow same-site relative redirects after login. */
export function safeNext(next: string | null) {
	return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

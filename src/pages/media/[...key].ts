import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

/** Streams a photo from R2. Keys are random and immutable, so cache aggressively (privately). */
export const GET: APIRoute = async ({ params, request }) => {
	const key = params.key;
	if (!key || !key.startsWith('people/')) return new Response('Not found', { status: 404 });

	const object = await env.MEDIA.get(key, { onlyIf: request.headers });
	if (!object) return new Response('Not found', { status: 404 });

	const headers = new Headers();
	object.writeHttpMetadata(headers);
	headers.set('etag', object.httpEtag);
	headers.set('cache-control', 'private, max-age=31536000, immutable');

	// `onlyIf` matched an If-None-Match / If-Modified-Since precondition.
	if (!('body' in object)) return new Response(null, { status: 304, headers });
	return new Response(object.body, { headers });
};

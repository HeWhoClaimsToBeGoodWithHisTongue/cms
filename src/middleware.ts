import { defineMiddleware } from 'astro:middleware';

const PUBLIC_PATHS = new Set(['/login', '/favicon.svg', '/favicon.ico']);

export const onRequest = defineMiddleware(async (context, next) => {
	const { pathname, search } = context.url;
	if (PUBLIC_PATHS.has(pathname)) return next();

	if (await context.session?.get('authed')) return next();

	const wantsHtml = !pathname.startsWith('/_actions/') && !pathname.startsWith('/media/');
	if (!wantsHtml) return new Response('Unauthorized', { status: 401 });
	return context.redirect(`/login?next=${encodeURIComponent(pathname + search)}`);
});

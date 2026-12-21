import { handle } from '@astrojs/cloudflare/handler';
import { getDb } from './server/db';
import { redeemLiveTicket } from './server/live';
import { refreshGooglePins } from './server/services/pins';

export { ReminderHub } from './server/hub';

export default {
	async fetch(request, env, ctx) {
		const url = new URL(request.url);

		// Live updates bypass Astro so the 101 response reaches the browser untouched.
		// The socket is authorized by a one-time ticket issued to a signed-in session.
		if (url.pathname === '/live') {
			if (!(await redeemLiveTicket(env, url.searchParams.get('ticket')))) {
				return new Response('Unauthorized', { status: 401 });
			}
			return ctx.exports.ReminderHub.getByName('owner').fetch(request);
		}

		return handle(request, env, ctx);
	},

	async scheduled(_controller, env, ctx) {
		ctx.waitUntil(ctx.exports.ReminderHub.getByName('owner').reschedule());
		// Google pins may only be cached for 30 days; refresh the ones getting old.
		ctx.waitUntil(refreshGooglePins(getDb(env.DB)));
	},
} satisfies ExportedHandler<Env>;

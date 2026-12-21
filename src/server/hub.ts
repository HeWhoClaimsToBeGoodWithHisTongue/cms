import { DurableObject } from 'cloudflare:workers';
import { getDb } from './db';
import { fireDueReminders, nextDueAt, type ReminderWithPerson } from './services/reminders';

/** Messages pushed to every open tab. */
export type HubEvent =
	| { type: 'changed'; scopes: Scope[] }
	| { type: 'reminders'; reminders: ReminderWithPerson[] };

/** Which client caches a change affects. Mirrors the TanStack Query key roots. */
export type Scope = 'people' | 'outings' | 'reminders' | 'stats' | 'venues' | 'settings';

/**
 * One instance per app (addressed by name "owner").
 *
 * - Holds the browser WebSockets (hibernatable, so idle tabs cost nothing).
 * - Owns the reminder alarm: it always points at the earliest pending reminder
 *   in D1. When it fires, due reminders are marked fired and pushed to clients.
 */
export class ReminderHub extends DurableObject<Env> {
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		// Answer keepalive pings without waking the object.
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	async fetch(request: Request): Promise<Response> {
		if (request.headers.get('Upgrade') !== 'websocket') {
			return new Response('Expected a WebSocket upgrade', { status: 426 });
		}
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		return new Response(null, { status: 101, webSocket: client });
	}

	async webSocketMessage() {
		// Clients only send pings, which the auto-response handles.
	}

	async webSocketClose(ws: WebSocket, code: number) {
		try {
			ws.close(code, 'closing');
		} catch {
			// Already closed.
		}
	}

	broadcast(event: HubEvent) {
		const payload = JSON.stringify(event);
		for (const ws of this.ctx.getWebSockets()) {
			try {
				ws.send(payload);
			} catch {
				// Socket went away between listing and sending.
			}
		}
	}

	/** Points the alarm at the next pending reminder (or clears it). Call after any reminder change. */
	async reschedule(): Promise<number | null> {
		const next = await nextDueAt(getDb(this.env.DB));
		if (next == null) {
			await this.ctx.storage.deleteAlarm();
		} else {
			await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1_000));
		}
		return next;
	}

	async alarm() {
		const fired = await fireDueReminders(getDb(this.env.DB));
		if (fired.length > 0) {
			this.broadcast({ type: 'reminders', reminders: fired });
			this.broadcast({ type: 'changed', scopes: ['reminders'] });
		}
		await this.reschedule();
	}
}

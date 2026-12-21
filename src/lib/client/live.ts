import type { QueryClient } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import type { HubEvent } from '../../server/hub';

type ReminderHandler = (event: Extract<HubEvent, { type: 'reminders' }>) => void;

/**
 * Keeps one WebSocket to the ReminderHub open per tab. `changed` events
 * invalidate the matching query roots; `reminders` events go to the handler
 * (toasts). Reconnects with backoff and pings to stay alive through proxies.
 */
export function connectLive(client: QueryClient, onReminders: ReminderHandler) {
	let socket: WebSocket | null = null;
	let stopped = false;
	let attempt = 0;
	let ping: ReturnType<typeof setInterval> | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;

	const schedule = () => {
		if (stopped) return;
		const delay = Math.min(30_000, 1_000 * 2 ** attempt++) * (0.75 + Math.random() / 2);
		retry = setTimeout(open, delay);
	};

	async function open() {
		const { data, error } = await actions.live.ticket();
		if (stopped) return;
		if (error) {
			// 401 means the session ended; go to login instead of retrying forever.
			if (error.code === 'UNAUTHORIZED') return window.location.assign('/login');
			return schedule();
		}
		const url = new URL('/live', window.location.href);
		url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
		url.searchParams.set('ticket', data.ticket);
		socket = new WebSocket(url);
		socket.onopen = () => {
			attempt = 0;
			ping = setInterval(() => socket?.readyState === WebSocket.OPEN && socket.send('ping'), 25_000);
			// Anything could have changed while we were offline.
			if (attempt === 0) client.invalidateQueries();
		};
		socket.onmessage = (message) => {
			if (message.data === 'pong') return;
			const event = JSON.parse(String(message.data)) as HubEvent;
			if (event.type === 'changed') {
				for (const scope of event.scopes) client.invalidateQueries({ queryKey: [scope] });
			} else if (event.type === 'reminders') {
				onReminders(event);
			}
		};
		socket.onclose = () => {
			clearInterval(ping);
			socket = null;
			schedule();
		};
	}

	open();

	return () => {
		stopped = true;
		clearInterval(ping);
		clearTimeout(retry);
		socket?.close();
	};
}

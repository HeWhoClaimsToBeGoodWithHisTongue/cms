import { ActionError, defineAction, type ActionAPIContext } from 'astro:actions';
import { z } from 'astro/zod';
import { env } from 'cloudflare:workers';
import { DAY_MS } from '../lib/domain';
import {
	idInput,
	movePersonInput,
	outingInput,
	outingPatch,
	personInput,
	personPatch,
	rangeInput,
	reminderInput,
} from '../lib/schemas';
import { getDb } from '../server/db';
import type { Scope } from '../server/hub';
import { issueLiveTicket, publish, readCachedStats, writeCachedStats } from '../server/live';
import * as outings from '../server/services/outings';
import * as people from '../server/services/people';
import * as reminders from '../server/services/reminders';
import { computeStats, type Stats } from '../server/services/stats';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp',
	'image/gif': 'gif',
	'image/avif': 'avif',
};

/** Broadcast after the response is sent; the alarm is rescheduled when reminders may have moved. */
function changed(context: ActionAPIContext, scopes: Scope[], reschedule = true) {
	const ctx = context.locals.cfContext;
	ctx.waitUntil(publish(ctx, scopes, { reschedule }));
}

function notFound(what: string): never {
	throw new ActionError({ code: 'NOT_FOUND', message: `${what} not found` });
}

export const server = {
	people: {
		list: defineAction({
			input: z.object({ includeArchived: z.boolean().default(false) }).default({ includeArchived: false }),
			handler: (input) => people.listPeople(getDb(), input),
		}),
		get: defineAction({
			input: idInput,
			handler: async ({ id }) => (await people.getPersonDetail(getDb(), id)) ?? notFound('Person'),
		}),
		create: defineAction({
			input: personInput,
			handler: async (input, context) => {
				const person = await people.createPerson(getDb(), input);
				changed(context, ['people', 'reminders']);
				return person;
			},
		}),
		update: defineAction({
			input: personPatch,
			handler: async ({ id, ...patch }, context) => {
				const person = (await people.updatePerson(getDb(), id, patch)) ?? notFound('Person');
				changed(context, ['people', 'reminders', 'outings']);
				return person;
			},
		}),
		move: defineAction({
			input: movePersonInput,
			handler: async ({ id, stage, position }, context) => {
				const person = (await people.movePerson(getDb(), id, stage, position)) ?? notFound('Person');
				changed(context, ['people', 'reminders']);
				return person;
			},
		}),
		logContact: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				const person = (await people.logContact(getDb(), id)) ?? notFound('Person');
				changed(context, ['people', 'reminders']);
				return person;
			},
		}),
		archive: defineAction({
			input: idInput.extend({ archived: z.boolean() }),
			handler: async ({ id, archived }, context) => {
				const person = (await people.setArchived(getDb(), id, archived)) ?? notFound('Person');
				changed(context, ['people', 'reminders']);
				return person;
			},
		}),
		remove: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				const removed = (await people.deletePerson(getDb(), id)) ?? notFound('Person');
				if (removed.photoKey) context.locals.cfContext.waitUntil(env.MEDIA.delete(removed.photoKey));
				changed(context, ['people', 'outings', 'reminders']);
				return { id };
			},
		}),
		uploadPhoto: defineAction({
			accept: 'form',
			input: z.object({ id: z.string().min(1), photo: z.instanceof(File) }),
			handler: async ({ id, photo }, context) => {
				const ext = PHOTO_TYPES[photo.type];
				if (!ext) throw new ActionError({ code: 'BAD_REQUEST', message: 'Use a JPEG, PNG, WebP, GIF or AVIF image' });
				if (photo.size > MAX_PHOTO_BYTES) throw new ActionError({ code: 'BAD_REQUEST', message: 'Photos must be 5 MB or smaller' });

				const db = getDb();
				const existing = (await people.findPerson(db, id)) ?? notFound('Person');
				const key = `people/${id}/${crypto.randomUUID()}.${ext}`;
				await env.MEDIA.put(key, photo.stream(), { httpMetadata: { contentType: photo.type } });
				const person = await people.setPhoto(db, id, key);
				if (existing.photoKey) context.locals.cfContext.waitUntil(env.MEDIA.delete(existing.photoKey));
				changed(context, ['people'], false);
				return person;
			},
		}),
		removePhoto: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				const db = getDb();
				const existing = (await people.findPerson(db, id)) ?? notFound('Person');
				if (existing.photoKey) context.locals.cfContext.waitUntil(env.MEDIA.delete(existing.photoKey));
				const person = await people.setPhoto(db, id, null);
				changed(context, ['people'], false);
				return person;
			},
		}),
	},

	outings: {
		range: defineAction({
			input: rangeInput,
			handler: ({ from, to }) => outings.listOutingsInRange(getDb(), from, to),
		}),
		recent: defineAction({
			handler: () => outings.listRecentOutings(getDb()),
		}),
		upcoming: defineAction({
			handler: () => outings.listUpcomingOutings(getDb()),
		}),
		create: defineAction({
			input: outingInput,
			handler: async (input, context) => {
				const outing = await outings.createOuting(getDb(), input);
				changed(context, ['outings', 'people', 'reminders']);
				return outing;
			},
		}),
		update: defineAction({
			input: outingPatch,
			handler: async ({ id, ...patch }, context) => {
				const outing = (await outings.updateOuting(getDb(), id, patch)) ?? notFound('Date');
				changed(context, ['outings', 'people', 'reminders']);
				return outing;
			},
		}),
		remove: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				await outings.deleteOuting(getDb(), id);
				changed(context, ['outings', 'people', 'reminders']);
				return { id };
			},
		}),
	},

	reminders: {
		active: defineAction({
			handler: () => reminders.listActiveReminders(getDb()),
		}),
		range: defineAction({
			input: rangeInput,
			handler: ({ from, to }) => reminders.listRemindersInRange(getDb(), from, to),
		}),
		create: defineAction({
			input: reminderInput,
			handler: async (input, context) => {
				const reminder = await reminders.createCustomReminder(getDb(), input);
				changed(context, ['reminders']);
				return reminder;
			},
		}),
		dismiss: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				await reminders.dismissReminder(getDb(), id);
				changed(context, ['reminders']);
				return { id };
			},
		}),
		snooze: defineAction({
			input: idInput.extend({ until: z.number().int().positive().optional() }),
			handler: async ({ id, until }, context) => {
				await reminders.snoozeReminder(getDb(), id, until ?? Date.now() + DAY_MS);
				changed(context, ['reminders']);
				return { id };
			},
		}),
		remove: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				await reminders.deleteReminder(getDb(), id);
				changed(context, ['reminders']);
				return { id };
			},
		}),
	},

	stats: {
		get: defineAction({
			input: z.object({ tz: z.number().int().min(-840).max(840).default(0) }),
			handler: async ({ tz }): Promise<Stats> => {
				const cached = await readCachedStats<Stats>(tz);
				if (cached) return cached;
				const stats = await computeStats(getDb(), tz);
				await writeCachedStats(tz, stats);
				return stats;
			},
		}),
	},

	live: {
		ticket: defineAction({
			handler: async () => ({ ticket: await issueLiveTicket() }),
		}),
	},
};

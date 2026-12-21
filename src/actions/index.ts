import { ActionError, defineAction, type ActionAPIContext } from 'astro:actions';
import { z } from 'astro/zod';
import { env } from 'cloudflare:workers';
import { DAY_MS } from '../lib/domain';
import {
	idInput,
	insightsHealthInput,
	insightsScanInput,
	linkOutingsInput,
	mergeVenuesInput,
	movePersonInput,
	outingInput,
	outingPatch,
	personInput,
	personPatch,
	placeDetailsInput,
	placeSearchInput,
	rangeInput,
	reminderInput,
	scheduleCheckInput,
	settingsPatch,
	venueCandidate,
	venueInput,
	venuePatch,
} from '../lib/schemas';
import { getDb, type Db } from '../server/db';
import type { Scope } from '../server/hub';
import { issueLiveTicket, publish, readCachedStats, writeCachedStats } from '../server/live';
import { getPlace, mapsEnabled, MapsError, searchPlaces } from '../server/maps';
import { signalsOf } from '../server/maps/google';
import * as outings from '../server/services/outings';
import * as people from '../server/services/people';
import * as reminders from '../server/services/reminders';
import { checkDraft, dataHealth, scanRange } from '../server/services/insights';
import { getSettings, updateSettings } from '../server/services/settings';
import { computeStats, type Stats } from '../server/services/stats';
import * as venues from '../server/services/venues';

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

function badRequest(message: string): never {
	throw new ActionError({ code: 'BAD_REQUEST', message });
}

/** Google errors become readable action errors instead of 500s. */
async function maps<T>(work: () => Promise<T>): Promise<T> {
	try {
		return await work();
	} catch (err) {
		if (err instanceof MapsError) {
			const code = err.status === 429 ? 'TOO_MANY_REQUESTS' : err.status === 503 ? 'SERVICE_UNAVAILABLE' : 'BAD_GATEWAY';
			throw new ActionError({ code, message: err.message });
		}
		throw err;
	}
}

async function assertVenue(db: Db, venueId: string | null | undefined) {
	if (venueId && !(await venues.findVenue(db, venueId))) notFound('Place');
}

/** A patch may move only the start or only the end, so check the pair as it will be saved. */
async function assertOutingTimes(db: Db, id: string, patch: { startsAt?: number; endsAt?: number | null }) {
	if (patch.startsAt === undefined && patch.endsAt === undefined) return;
	const current = await db.query.outings.findFirst({ where: (o, { eq }) => eq(o.id, id) });
	if (!current) notFound('Date');
	const start = patch.startsAt ?? current.startsAt;
	const end = patch.endsAt !== undefined ? patch.endsAt : current.endsAt;
	if (end != null && end <= start) badRequest('The end time has to be after the start');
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
			handler: async ({ id, stage, position, ghostedBy }, context) => {
				const person = (await people.movePerson(getDb(), id, stage, position, ghostedBy)) ?? notFound('Person');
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
				const db = getDb();
				await assertVenue(db, input.venueId);
				const outing = await outings.createOuting(db, input);
				changed(context, ['outings', 'people', 'reminders', 'venues']);
				return outing;
			},
		}),
		update: defineAction({
			input: outingPatch,
			handler: async ({ id, ...patch }, context) => {
				const db = getDb();
				await assertVenue(db, patch.venueId);
				await assertOutingTimes(db, id, patch);
				const outing = (await outings.updateOuting(db, id, patch)) ?? notFound('Date');
				changed(context, ['outings', 'people', 'reminders', 'venues']);
				return outing;
			},
		}),
		remove: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				await outings.deleteOuting(getDb(), id);
				changed(context, ['outings', 'people', 'reminders', 'venues']);
				return { id };
			},
		}),
		/** The rules engine on an unsaved date: clashes, travel to its neighbours, repeats at its place. */
		check: defineAction({
			input: scheduleCheckInput,
			handler: async (input) => {
				const db = getDb();
				return checkDraft(db, input, await getSettings(db));
			},
		}),
	},

	/** Structured findings from the deterministic rules engine (src/lib/rules). */
	insights: {
		/** Every schedule and venue finding for the dates starting in a range. */
		scan: defineAction({
			input: insightsScanInput,
			handler: async (range) => {
				const db = getDb();
				return scanRange(db, range, await getSettings(db));
			},
		}),
		/** What in the records stops the rules being sure: missing pins, end times, zones, duplicates. */
		health: defineAction({
			input: insightsHealthInput,
			handler: async ({ viewerTimeZone }) => {
				const db = getDb();
				return dataHealth(db, viewerTimeZone, await getSettings(db));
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

	venues: {
		list: defineAction({
			handler: () => venues.listVenues(getDb()),
		}),
		get: defineAction({
			input: idInput,
			handler: async ({ id }) => {
				const db = getDb();
				const detail = (await venues.getVenueDetail(db, id)) ?? notFound('Place');
				return { ...detail, fromHome: await venues.travelFromHome(detail.venue, await getSettings(db)) };
			},
		}),
		create: defineAction({
			input: venueInput,
			handler: async (input, context) => {
				const venue = await venues.createVenue(getDb(), input);
				changed(context, ['venues'], false);
				return venue;
			},
		}),
		update: defineAction({
			input: venuePatch,
			handler: async ({ id, ...patch }, context) => {
				const venue = (await venues.updateVenue(getDb(), id, patch)) ?? notFound('Place');
				changed(context, ['venues', 'outings'], false);
				return venue;
			},
		}),
		remove: defineAction({
			input: idInput,
			handler: async ({ id }, context) => {
				(await venues.deleteVenue(getDb(), id)) ?? notFound('Place');
				changed(context, ['venues', 'outings', 'people'], false);
				return { id };
			},
		}),
		merge: defineAction({
			input: mergeVenuesInput,
			handler: async ({ sourceId, targetId }, context) => {
				if (sourceId === targetId) badRequest('Pick a different place to merge into');
				const venue = (await venues.mergeVenues(getDb(), sourceId, targetId)) ?? notFound('Place');
				changed(context, ['venues', 'outings', 'people'], false);
				return venue;
			},
		}),
		duplicates: defineAction({
			input: venueCandidate,
			handler: ({ excludeId, ...candidate }) => venues.duplicatesFor(getDb(), candidate, excludeId),
		}),
		suggestions: defineAction({
			handler: () => venues.suggestVenues(getDb()),
		}),
		link: defineAction({
			input: linkOutingsInput,
			handler: async ({ venueId, outingIds }, context) => {
				const db = getDb();
				await assertVenue(db, venueId);
				const linked = await venues.linkOutings(db, venueId, outingIds);
				changed(context, ['venues', 'outings', 'people'], false);
				return { linked };
			},
		}),
	},

	/** Google Maps lookups, proxied so the key never reaches the browser. */
	places: {
		search: defineAction({
			input: placeSearchInput,
			handler: ({ q, sessionToken, near }) => maps(() => searchPlaces(q, sessionToken, near)),
		}),
		/**
		 * Resolves a suggestion into a venue candidate. Returns the saved venue if this
		 * Google place is already in the book, plus any saved places it might duplicate.
		 */
		details: defineAction({
			input: placeDetailsInput,
			handler: async ({ placeId, sessionToken, name }) => {
				const place = await maps(() => getPlace(placeId, { sessionToken }));
				const candidate = {
					name,
					address: place.address,
					area: place.area,
					lat: place.lat,
					lng: place.lng,
					provider: 'google' as const,
					providerPlaceId: place.placeId,
					timeZone: place.timeZone,
					placeSignals: signalsOf(place, Date.now()),
				};
				const matches = await venues.duplicatesFor(getDb(), candidate);
				const existing = matches.find((m) => m.level === 'same')?.venue ?? null;
				return { candidate, existing, duplicates: matches.filter((m) => m.level !== 'same') };
			},
		}),
	},

	settings: {
		get: defineAction({
			handler: async () => ({ ...(await getSettings(getDb())), mapsEnabled: mapsEnabled() }),
		}),
		update: defineAction({
			input: settingsPatch,
			handler: async (patch, context) => {
				const next = await updateSettings(getDb(), patch);
				changed(context, ['settings', 'outings'], false);
				return { ...next, mapsEnabled: mapsEnabled() };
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

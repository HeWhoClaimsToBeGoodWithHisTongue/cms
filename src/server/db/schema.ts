import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { GhostedBy, OutingStatus, PersonEventKind, PlaceSignals, ReminderKind, Source, Stage, VenueProvider, VenueScale } from '../../lib/domain';

// All timestamps are epoch milliseconds so they serialize cleanly to the client.
// Calendar-only values (birthday, met on) are ISO `YYYY-MM-DD` strings.
//
// Migrations must stay additive (new tables, nullable columns, indexes). D1 always
// enforces foreign keys, and `defer_foreign_keys` does not stop ON DELETE CASCADE,
// so rebuilding `people` or `outings` would silently delete dates and reminders.

const now = sql`(cast(unixepoch('subsec') * 1000 as integer))`;

export const people = sqliteTable(
	'people',
	{
		id: text('id').primaryKey(),
		name: text('name').notNull(),
		nickname: text('nickname'),
		photoKey: text('photo_key'),
		source: text('source').$type<Source>().notNull().default('other'),
		stage: text('stage').$type<Stage>().notNull().default('matched'),
		/** In Ghosted: who went quiet. Null outside Ghosted, or when it hasn't been said. */
		ghostedBy: text('ghosted_by').$type<GhostedBy>(),
		/** Furthest forward stage ever reached, for the funnel. */
		peakRank: integer('peak_rank').notNull().default(0),
		/** Sort order within a pipeline column. */
		position: real('position').notNull().default(0),
		/** Chemistry, 1–5. */
		vibe: integer('vibe'),
		phone: text('phone'),
		instagram: text('instagram'),
		birthday: text('birthday'),
		metOn: text('met_on'),
		tags: text('tags', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
		notes: text('notes'),
		/** Nudge me if we haven't spoken in this many days. */
		nudgeEveryDays: integer('nudge_every_days'),
		lastContactedAt: integer('last_contacted_at'),
		createdAt: integer('created_at').notNull().default(now),
		updatedAt: integer('updated_at').notNull().default(now),
		archivedAt: integer('archived_at'),
	},
	(t) => [index('people_stage_position').on(t.stage, t.position)],
);

/**
 * A place dates happen. Identity is the Google place ID when there is one; otherwise
 * the normalised name plus distance (see lib/venue-identity.ts) flags likely duplicates.
 */
export const venues = sqliteTable(
	'venues',
	{
		id: text('id').primaryKey(),
		name: text('name').notNull(),
		/** Normalised name for matching: lowercase, no accents or punctuation, "the"/"&" folded. */
		nameKey: text('name_key').notNull(),
		/** Other names this place has been saved under (kept when duplicates are merged). */
		aliases: text('aliases', { mode: 'json' }).$type<string[]>().notNull().default(sql`'[]'`),
		address: text('address'),
		/** Neighbourhood or locality, for the one-line place label. */
		area: text('area'),
		/** WGS84 degrees. Null until the place has a pin. */
		lat: real('lat'),
		lng: real('lng'),
		provider: text('provider').$type<VenueProvider>(),
		providerPlaceId: text('provider_place_id'),
		/** When the pin was last fetched from the provider. */
		geocodedAt: integer('geocoded_at'),
		category: text('category'),
		notes: text('notes'),
		/** IANA zone of the place ("Europe/London"). From Google, or null when unknown. */
		timeZone: text('time_zone'),
		/** What the place is like, as you've said: busy and public, or small and intimate. */
		scale: text('scale').$type<VenueScale>(),
		/** Google's place types, cached on the same 30-day terms as the pin. */
		placeSignals: text('place_signals', { mode: 'json' }).$type<PlaceSignals>(),
		/** The place's public star rating (0–5), as you looked it up and reported it. */
		publicRating: real('public_rating'),
		/** How many public reviews that rating is based on, as reported: the popularity signal. */
		publicReviewCount: integer('public_review_count'),
		/** When the rating or review count was last reported. */
		ratingReportedAt: integer('rating_reported_at'),
		createdAt: integer('created_at').notNull().default(now),
		updatedAt: integer('updated_at').notNull().default(now),
	},
	(t) => [
		// NULLs never collide, so venues without a provider ID are unconstrained.
		uniqueIndex('venues_provider_place').on(t.provider, t.providerPlaceId),
		index('venues_name_key').on(t.nameKey),
		index('venues_lat_lng').on(t.lat, t.lng),
	],
);

export const outings = sqliteTable(
	'outings',
	{
		id: text('id').primaryKey(),
		personId: text('person_id')
			.notNull()
			.references(() => people.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		startsAt: integer('starts_at').notNull(),
		/** Null means "the usual length" (DEFAULT_DATE_MINUTES or the setting). */
		endsAt: integer('ends_at'),
		/** IANA zone the times were entered in. Null on dates saved before zones were kept. */
		timeZone: text('time_zone'),
		/** Free-text place, kept for dates without a venue and as a fallback label. */
		location: text('location'),
		venueId: text('venue_id').references(() => venues.id, { onDelete: 'set null' }),
		status: text('status').$type<OutingStatus>().notNull().default('planned'),
		/** How it went, 1–5. */
		rating: integer('rating'),
		spend: real('spend'),
		notes: text('notes'),
		/** Minutes before `startsAt` to send a reminder. Null for none. */
		remindMinutesBefore: integer('remind_minutes_before'),
		createdAt: integer('created_at').notNull().default(now),
		updatedAt: integer('updated_at').notNull().default(now),
	},
	(t) => [
		index('outings_starts_at').on(t.startsAt),
		index('outings_person').on(t.personId),
		index('outings_venue').on(t.venueId, t.startsAt),
	],
);

export const reminders = sqliteTable(
	'reminders',
	{
		id: text('id').primaryKey(),
		kind: text('kind').$type<ReminderKind>().notNull(),
		personId: text('person_id').references(() => people.id, { onDelete: 'cascade' }),
		outingId: text('outing_id').references(() => outings.id, { onDelete: 'cascade' }),
		message: text('message').notNull(),
		dueAt: integer('due_at').notNull(),
		firedAt: integer('fired_at'),
		dismissedAt: integer('dismissed_at'),
		createdAt: integer('created_at').notNull().default(now),
	},
	(t) => [index('reminders_due').on(t.dueAt), index('reminders_person').on(t.personId)],
);

/** A person's history: when they were added, stage moves, logged contact, archiving. */
export const personEvents = sqliteTable(
	'person_events',
	{
		id: text('id').primaryKey(),
		personId: text('person_id')
			.notNull()
			.references(() => people.id, { onDelete: 'cascade' }),
		kind: text('kind').$type<PersonEventKind>().notNull(),
		fromStage: text('from_stage').$type<Stage>(),
		toStage: text('to_stage').$type<Stage>(),
		/** On a move into Ghosted: who went quiet. */
		ghostedBy: text('ghosted_by').$type<GhostedBy>(),
		at: integer('at').notNull(),
		createdAt: integer('created_at').notNull().default(now),
	},
	(t) => [index('person_events_person_at').on(t.personId, t.at)],
);

/** App-wide preferences as JSON values (home base, travel mode, usual date length). */
export const settings = sqliteTable('settings', {
	key: text('key').primaryKey(),
	value: text('value', { mode: 'json' }).notNull(),
	updatedAt: integer('updated_at').notNull().default(now),
});

export type Person = typeof people.$inferSelect;
export type NewPerson = typeof people.$inferInsert;
export type Outing = typeof outings.$inferSelect;
export type Reminder = typeof reminders.$inferSelect;
export type Venue = typeof venues.$inferSelect;
export type PersonEvent = typeof personEvents.$inferSelect;

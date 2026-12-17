import { sql } from 'drizzle-orm';
import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { OutingStatus, ReminderKind, Source, Stage } from '../../lib/domain';

// All timestamps are epoch milliseconds so they serialize cleanly to the client.
// Calendar-only values (birthday, met on) are ISO `YYYY-MM-DD` strings.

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

export const outings = sqliteTable(
	'outings',
	{
		id: text('id').primaryKey(),
		personId: text('person_id')
			.notNull()
			.references(() => people.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		startsAt: integer('starts_at').notNull(),
		location: text('location'),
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
	(t) => [index('outings_starts_at').on(t.startsAt), index('outings_person').on(t.personId)],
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

export type Person = typeof people.$inferSelect;
export type NewPerson = typeof people.$inferInsert;
export type Outing = typeof outings.$inferSelect;
export type Reminder = typeof reminders.$inferSelect;

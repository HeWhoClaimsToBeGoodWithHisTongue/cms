import { and, asc, desc, eq, getTableColumns, gte, lte } from 'drizzle-orm';
import type { OutingInput } from '../../lib/schemas';
import type { Db } from '../db';
import { outings, people, venues, type Outing } from '../db/schema';
import { clearOutingReminders, syncNudge, syncOutingReminder } from './reminders';

/** The saved place's name and area, for one-line labels. Null when the date has no venue. */
export type OutingPlace = { venueName: string | null; venueArea: string | null };
export type OutingWithPerson = Outing & OutingPlace & { personName: string; personPhotoKey: string | null };

export const placeColumns = { venueName: venues.name, venueArea: venues.area };

const withPerson = {
	...getTableColumns(outings),
	...placeColumns,
	personName: people.name,
	personPhotoKey: people.photoKey,
};

export async function listOutingsInRange(db: Db, from: number, to: number): Promise<OutingWithPerson[]> {
	return db
		.select(withPerson)
		.from(outings)
		.innerJoin(people, eq(people.id, outings.personId))
		.leftJoin(venues, eq(venues.id, outings.venueId))
		.where(and(gte(outings.startsAt, from), lte(outings.startsAt, to)))
		.orderBy(asc(outings.startsAt));
}

/**
 * Planned dates from three days ago onwards. Recent ones that have passed but are
 * still "planned" are the ones waiting to be rated.
 */
export async function listUpcomingOutings(db: Db, now = Date.now(), limit = 30): Promise<OutingWithPerson[]> {
	return db
		.select(withPerson)
		.from(outings)
		.innerJoin(people, eq(people.id, outings.personId))
		.leftJoin(venues, eq(venues.id, outings.venueId))
		.where(and(eq(outings.status, 'planned'), gte(outings.startsAt, now - 3 * 86_400_000)))
		.orderBy(asc(outings.startsAt))
		.limit(limit);
}

export async function listRecentOutings(db: Db, limit = 8): Promise<OutingWithPerson[]> {
	return db
		.select(withPerson)
		.from(outings)
		.innerJoin(people, eq(people.id, outings.personId))
		.leftJoin(venues, eq(venues.id, outings.venueId))
		.where(eq(outings.status, 'done'))
		.orderBy(desc(outings.startsAt))
		.limit(limit);
}

/** A date that happened counts as contact, which pushes the nudge back. */
async function touchContact(db: Db, outing: Outing) {
	if (outing.status !== 'done' || outing.startsAt > Date.now()) return;
	const person = await db.query.people.findFirst({ where: eq(people.id, outing.personId) });
	if (!person || (person.lastContactedAt ?? 0) >= outing.startsAt) return;
	const [updated] = await db
		.update(people)
		.set({ lastContactedAt: outing.startsAt })
		.where(eq(people.id, person.id))
		.returning();
	await syncNudge(db, updated);
}

async function personName(db: Db, personId: string) {
	const row = await db.query.people.findFirst({ where: eq(people.id, personId), columns: { name: true } });
	return row?.name ?? 'someone';
}

export async function createOuting(db: Db, input: OutingInput): Promise<Outing> {
	const [outing] = await db
		.insert(outings)
		.values({ ...input, id: crypto.randomUUID() })
		.returning();
	await syncOutingReminder(db, outing, await personName(db, outing.personId));
	await touchContact(db, outing);
	return outing;
}

export async function updateOuting(db: Db, id: string, patch: Partial<OutingInput>): Promise<Outing | null> {
	const [outing] = await db
		.update(outings)
		.set({ ...patch, updatedAt: Date.now() })
		.where(eq(outings.id, id))
		.returning();
	if (!outing) return null;
	await syncOutingReminder(db, outing, await personName(db, outing.personId));
	await touchContact(db, outing);
	return outing;
}

export async function deleteOuting(db: Db, id: string) {
	await clearOutingReminders(db, id);
	await db.delete(outings).where(eq(outings.id, id));
}

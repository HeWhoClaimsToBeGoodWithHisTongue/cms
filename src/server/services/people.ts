import { and, asc, desc, eq, isNull, max } from 'drizzle-orm';
import { stageMeta, type Stage } from '../../lib/domain';
import type { PersonInput } from '../../lib/schemas';
import type { Db } from '../db';
import { outings, people, type Person } from '../db/schema';
import { listRemindersForPerson, syncNudge } from './reminders';

export async function listPeople(db: Db, opts: { includeArchived?: boolean } = {}): Promise<Person[]> {
	return db
		.select()
		.from(people)
		.where(opts.includeArchived ? undefined : isNull(people.archivedAt))
		.orderBy(asc(people.stage), asc(people.position));
}

export async function findPerson(db: Db, id: string): Promise<Person | undefined> {
	return db.query.people.findFirst({ where: eq(people.id, id) });
}

export async function getPersonDetail(db: Db, id: string) {
	const person = await findPerson(db, id);
	if (!person) return null;
	const [timeline, personReminders] = await Promise.all([
		db.select().from(outings).where(eq(outings.personId, id)).orderBy(desc(outings.startsAt)),
		listRemindersForPerson(db, id),
	]);
	return { person, outings: timeline, reminders: personReminders };
}

async function endOfColumn(db: Db, stage: Stage) {
	const [row] = await db
		.select({ top: max(people.position) })
		.from(people)
		.where(and(eq(people.stage, stage), isNull(people.archivedAt)));
	return (row?.top ?? 0) + 1;
}

function peakFor(stage: Stage, previousPeak = 0) {
	return Math.max(previousPeak, stageMeta(stage).rank);
}

export async function createPerson(db: Db, input: PersonInput): Promise<Person> {
	const [person] = await db
		.insert(people)
		.values({
			...input,
			id: crypto.randomUUID(),
			peakRank: peakFor(input.stage),
			position: await endOfColumn(db, input.stage),
			lastContactedAt: Date.now(),
		})
		.returning();
	await syncNudge(db, person);
	return person;
}

export async function updatePerson(db: Db, id: string, patch: Partial<PersonInput>): Promise<Person | null> {
	const current = await findPerson(db, id);
	if (!current) return null;
	const stageChanged = patch.stage && patch.stage !== current.stage;
	const [person] = await db
		.update(people)
		.set({
			...patch,
			...(stageChanged && patch.stage
				? { peakRank: peakFor(patch.stage, current.peakRank), position: await endOfColumn(db, patch.stage) }
				: {}),
			updatedAt: Date.now(),
		})
		.where(eq(people.id, id))
		.returning();
	if (stageChanged || 'nudgeEveryDays' in patch) await syncNudge(db, person);
	return person;
}

/** Drag-and-drop on the pipeline board: change column and/or order. */
export async function movePerson(db: Db, id: string, stage: Stage, position: number): Promise<Person | null> {
	const current = await findPerson(db, id);
	if (!current) return null;
	const [person] = await db
		.update(people)
		.set({ stage, position, peakRank: peakFor(stage, current.peakRank), updatedAt: Date.now() })
		.where(eq(people.id, id))
		.returning();
	if (stage !== current.stage) await syncNudge(db, person);
	return person;
}

export async function logContact(db: Db, id: string, at = Date.now()): Promise<Person | null> {
	const [person] = await db
		.update(people)
		.set({ lastContactedAt: at, updatedAt: Date.now() })
		.where(eq(people.id, id))
		.returning();
	if (!person) return null;
	await syncNudge(db, person);
	return person;
}

export async function setArchived(db: Db, id: string, archived: boolean): Promise<Person | null> {
	const [person] = await db
		.update(people)
		.set({ archivedAt: archived ? Date.now() : null, updatedAt: Date.now() })
		.where(eq(people.id, id))
		.returning();
	if (!person) return null;
	await syncNudge(db, person);
	return person;
}

export async function setPhoto(db: Db, id: string, photoKey: string | null): Promise<Person | null> {
	const [person] = await db
		.update(people)
		.set({ photoKey, updatedAt: Date.now() })
		.where(eq(people.id, id))
		.returning();
	return person ?? null;
}

/** Deletes the person; their dates and reminders cascade. Returns the photo key to clean up. */
export async function deletePerson(db: Db, id: string): Promise<{ photoKey: string | null } | null> {
	const [row] = await db.delete(people).where(eq(people.id, id)).returning({ photoKey: people.photoKey });
	return row ?? null;
}

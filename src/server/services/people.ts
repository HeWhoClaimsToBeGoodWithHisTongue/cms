import { and, asc, desc, eq, getTableColumns, isNull, max } from 'drizzle-orm';
import { ghostedByAfter, stageMeta, type GhostedBy, type Stage } from '../../lib/domain';
import type { PersonInput } from '../../lib/schemas';
import type { Db } from '../db';
import { outings, people, venues, type Person } from '../db/schema';
import { correctGhostedBy, listPersonEvents, recordEvent } from './history';
import { placeColumns } from './outings';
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
	const [timeline, personReminders, events] = await Promise.all([
		db
			.select({ ...getTableColumns(outings), ...placeColumns })
			.from(outings)
			.leftJoin(venues, eq(venues.id, outings.venueId))
			.where(eq(outings.personId, id))
			.orderBy(desc(outings.startsAt)),
		listRemindersForPerson(db, id),
		listPersonEvents(db, id),
	]);
	return { person, outings: timeline, reminders: personReminders, events };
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
			ghostedBy: ghostedByAfter(null, input.stage, input.ghostedBy),
			id: crypto.randomUUID(),
			peakRank: peakFor(input.stage),
			position: await endOfColumn(db, input.stage),
			lastContactedAt: Date.now(),
		})
		.returning();
	await recordEvent(db, { personId: person.id, kind: 'created', toStage: person.stage, ghostedBy: person.ghostedBy, at: person.createdAt });
	await syncNudge(db, person);
	return person;
}

export async function updatePerson(db: Db, id: string, patch: Partial<PersonInput>): Promise<Person | null> {
	const current = await findPerson(db, id);
	if (!current) return null;
	const stage = patch.stage ?? current.stage;
	const stageChanged = stage !== current.stage;
	const ghostedBy = ghostedByAfter(current, stage, patch.ghostedBy);
	const [person] = await db
		.update(people)
		.set({
			...patch,
			ghostedBy,
			...(stageChanged ? { peakRank: peakFor(stage, current.peakRank), position: await endOfColumn(db, stage) } : {}),
			updatedAt: Date.now(),
		})
		.where(eq(people.id, id))
		.returning();
	if (stageChanged) await recordEvent(db, { personId: id, kind: 'stage', fromStage: current.stage, toStage: stage, ghostedBy });
	else if (stage === 'ghosted' && ghostedBy !== current.ghostedBy) await correctGhostedBy(db, id, ghostedBy);
	if (stageChanged || 'nudgeEveryDays' in patch) await syncNudge(db, person);
	return person;
}

/** Drag-and-drop on the pipeline board: change column and/or order. */
export async function movePerson(
	db: Db,
	id: string,
	stage: Stage,
	position: number,
	given?: GhostedBy | null,
): Promise<Person | null> {
	const current = await findPerson(db, id);
	if (!current) return null;
	const ghostedBy = ghostedByAfter(current, stage, given);
	const [person] = await db
		.update(people)
		.set({ stage, position, ghostedBy, peakRank: peakFor(stage, current.peakRank), updatedAt: Date.now() })
		.where(eq(people.id, id))
		.returning();
	if (stage !== current.stage) {
		await recordEvent(db, { personId: id, kind: 'stage', fromStage: current.stage, toStage: stage, ghostedBy });
		await syncNudge(db, person);
	} else if (stage === 'ghosted' && ghostedBy !== current.ghostedBy) {
		await correctGhostedBy(db, id, ghostedBy);
	}
	return person;
}

export async function logContact(db: Db, id: string, at = Date.now()): Promise<Person | null> {
	const [person] = await db
		.update(people)
		.set({ lastContactedAt: at, updatedAt: Date.now() })
		.where(eq(people.id, id))
		.returning();
	if (!person) return null;
	await recordEvent(db, { personId: id, kind: 'contact', at });
	await syncNudge(db, person);
	return person;
}

export async function setArchived(db: Db, id: string, archived: boolean): Promise<Person | null> {
	const current = await findPerson(db, id);
	if (!current) return null;
	const [person] = await db
		.update(people)
		.set({ archivedAt: archived ? Date.now() : null, updatedAt: Date.now() })
		.where(eq(people.id, id))
		.returning();
	if (!person) return null;
	if ((current.archivedAt != null) !== archived) await recordEvent(db, { personId: id, kind: archived ? 'archived' : 'unarchived' });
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

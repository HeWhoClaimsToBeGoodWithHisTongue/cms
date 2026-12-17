import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, min, or } from 'drizzle-orm';
import { DAY_MS } from '../../lib/domain';
import type { Db } from '../db';
import { people, reminders, type Outing, type Person } from '../db/schema';

const pending = and(isNull(reminders.firedAt), isNull(reminders.dismissedAt));

export type ReminderWithPerson = typeof reminders.$inferSelect & {
	personName: string | null;
	personPhotoKey: string | null;
	personStage: Person['stage'] | null;
};

const withPerson = {
	id: reminders.id,
	kind: reminders.kind,
	personId: reminders.personId,
	outingId: reminders.outingId,
	message: reminders.message,
	dueAt: reminders.dueAt,
	firedAt: reminders.firedAt,
	dismissedAt: reminders.dismissedAt,
	createdAt: reminders.createdAt,
	personName: people.name,
	personPhotoKey: people.photoKey,
	personStage: people.stage,
};

/** Fired-but-undismissed reminders (the inbox), plus pending ones due in the next week. */
export async function listActiveReminders(db: Db, now = Date.now()): Promise<ReminderWithPerson[]> {
	return db
		.select(withPerson)
		.from(reminders)
		.leftJoin(people, eq(people.id, reminders.personId))
		.where(
			and(
				isNull(reminders.dismissedAt),
				or(isNotNull(reminders.firedAt), lte(reminders.dueAt, now + 7 * DAY_MS)),
			),
		)
		.orderBy(asc(reminders.dueAt));
}

export async function listRemindersInRange(db: Db, from: number, to: number): Promise<ReminderWithPerson[]> {
	return db
		.select(withPerson)
		.from(reminders)
		.leftJoin(people, eq(people.id, reminders.personId))
		.where(and(isNull(reminders.dismissedAt), gte(reminders.dueAt, from), lte(reminders.dueAt, to)))
		.orderBy(asc(reminders.dueAt));
}

export async function listRemindersForPerson(db: Db, personId: string) {
	return db
		.select()
		.from(reminders)
		.where(and(eq(reminders.personId, personId), isNull(reminders.dismissedAt)))
		.orderBy(asc(reminders.dueAt));
}

export async function createCustomReminder(
	db: Db,
	input: { personId?: string | null; message: string; dueAt: number },
) {
	const [row] = await db
		.insert(reminders)
		.values({
			id: crypto.randomUUID(),
			kind: 'custom',
			personId: input.personId ?? null,
			message: input.message,
			dueAt: input.dueAt,
		})
		.returning();
	return row;
}

export async function dismissReminder(db: Db, id: string) {
	await db.update(reminders).set({ dismissedAt: Date.now() }).where(eq(reminders.id, id));
}

export async function snoozeReminder(db: Db, id: string, until: number) {
	await db
		.update(reminders)
		.set({ dueAt: until, firedAt: null, dismissedAt: null })
		.where(eq(reminders.id, id));
}

export async function deleteReminder(db: Db, id: string) {
	await db.delete(reminders).where(eq(reminders.id, id));
}

/** Keep exactly one pending reminder for a planned date, or none. */
export async function syncOutingReminder(db: Db, outing: Outing, personName: string) {
	await db.delete(reminders).where(and(eq(reminders.outingId, outing.id), pending));
	if (outing.status !== 'planned' || outing.remindMinutesBefore == null) return;
	const dueAt = outing.startsAt - outing.remindMinutesBefore * 60_000;
	if (dueAt <= Date.now()) return;
	await db.insert(reminders).values({
		id: crypto.randomUUID(),
		kind: 'outing',
		personId: outing.personId,
		outingId: outing.id,
		message: `${outing.title} with ${personName}`,
		dueAt,
	});
}

/** Keep exactly one pending "haven't talked in a while" nudge per person, or none. */
export async function syncNudge(db: Db, person: Person) {
	await db
		.delete(reminders)
		.where(and(eq(reminders.personId, person.id), eq(reminders.kind, 'nudge'), pending));
	const inactive = person.archivedAt != null || person.stage === 'ghosted' || person.stage === 'ended';
	if (!person.nudgeEveryDays || inactive) return;
	const since = person.lastContactedAt ?? person.createdAt;
	await db.insert(reminders).values({
		id: crypto.randomUUID(),
		kind: 'nudge',
		personId: person.id,
		message: `You haven't spoken to ${person.name} in ${person.nudgeEveryDays} days`,
		dueAt: since + person.nudgeEveryDays * DAY_MS,
	});
}

export async function nextDueAt(db: Db): Promise<number | null> {
	const [row] = await db.select({ next: min(reminders.dueAt) }).from(reminders).where(pending);
	return row?.next ?? null;
}

/** Mark every pending reminder that is due as fired, and return them. */
export async function fireDueReminders(db: Db, now = Date.now()): Promise<ReminderWithPerson[]> {
	const due = await db
		.select({ id: reminders.id })
		.from(reminders)
		.where(and(pending, lte(reminders.dueAt, now)));
	if (due.length === 0) return [];
	const ids = due.map((r) => r.id);
	await db
		.update(reminders)
		.set({ firedAt: now })
		.where(inArray(reminders.id, ids));
	return db
		.select(withPerson)
		.from(reminders)
		.leftJoin(people, eq(people.id, reminders.personId))
		.where(inArray(reminders.id, ids))
		.orderBy(asc(reminders.dueAt));
}

/** Removes reminders tied to an outing (used before deleting or cancelling it). */
export async function clearOutingReminders(db: Db, outingId: string) {
	await db.delete(reminders).where(and(eq(reminders.outingId, outingId), pending));
}

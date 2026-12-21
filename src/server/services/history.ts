import { and, desc, eq } from 'drizzle-orm';
import type { GhostedBy, PersonEventKind, Stage } from '../../lib/domain';
import type { Db } from '../db';
import { personEvents, type PersonEvent } from '../db/schema';

export type NewPersonEvent = {
	personId: string;
	kind: PersonEventKind;
	fromStage?: Stage | null;
	toStage?: Stage | null;
	/** Moving into Ghosted: who went quiet, if it's been said. */
	ghostedBy?: GhostedBy | null;
	at?: number;
};

export async function recordEvent(db: Db, event: NewPersonEvent): Promise<void> {
	await db.insert(personEvents).values({
		id: crypto.randomUUID(),
		personId: event.personId,
		kind: event.kind,
		fromStage: event.fromStage ?? null,
		toStage: event.toStage ?? null,
		ghostedBy: event.toStage === 'ghosted' ? (event.ghostedBy ?? null) : null,
		at: event.at ?? Date.now(),
	});
}

/**
 * Saying (or changing) who went quiet after the fact corrects the latest move into
 * Ghosted rather than adding a new entry: it's a detail of that move, not a new one.
 */
export async function correctGhostedBy(db: Db, personId: string, ghostedBy: GhostedBy | null): Promise<void> {
	const [latest] = await db
		.select({ id: personEvents.id })
		.from(personEvents)
		.where(and(eq(personEvents.personId, personId), eq(personEvents.toStage, 'ghosted')))
		.orderBy(desc(personEvents.at))
		.limit(1);
	if (latest) await db.update(personEvents).set({ ghostedBy }).where(eq(personEvents.id, latest.id));
}

/** Newest first. */
export async function listPersonEvents(db: Db, personId: string): Promise<PersonEvent[]> {
	return db.select().from(personEvents).where(eq(personEvents.personId, personId)).orderBy(desc(personEvents.at));
}

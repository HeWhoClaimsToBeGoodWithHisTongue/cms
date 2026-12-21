import { desc, eq } from 'drizzle-orm';
import type { PersonEventKind, Stage } from '../../lib/domain';
import type { Db } from '../db';
import { personEvents, type PersonEvent } from '../db/schema';

export type NewPersonEvent = {
	personId: string;
	kind: PersonEventKind;
	fromStage?: Stage | null;
	toStage?: Stage | null;
	at?: number;
};

export async function recordEvent(db: Db, event: NewPersonEvent): Promise<void> {
	await db.insert(personEvents).values({
		id: crypto.randomUUID(),
		personId: event.personId,
		kind: event.kind,
		fromStage: event.fromStage ?? null,
		toStage: event.toStage ?? null,
		at: event.at ?? Date.now(),
	});
}

/** Newest first. */
export async function listPersonEvents(db: Db, personId: string): Promise<PersonEvent[]> {
	return db.select().from(personEvents).where(eq(personEvents.personId, personId)).orderBy(desc(personEvents.at));
}

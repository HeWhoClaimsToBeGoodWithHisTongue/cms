import { env } from 'cloudflare:workers';
import type { BatchItem } from 'drizzle-orm/batch';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

export function getDb(database: D1Database = env.DB) {
	return drizzle(database, { schema });
}

export type Db = ReturnType<typeof getDb>;
export { schema };

/**
 * Runs writes as one atomic D1 batch. D1 has no interactive transactions, so
 * multi-row changes that must land together (merges, deletes) go through here.
 */
export async function runBatch(db: Db, queries: BatchItem<'sqlite'>[]): Promise<void> {
	if (queries.length === 0) return;
	await db.batch(queries as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
}

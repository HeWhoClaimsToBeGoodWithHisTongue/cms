import { dehydrate, QueryClient, type DehydratedState } from '@tanstack/react-query';
import { getDb, type Db } from './db';

/**
 * Runs server-side loaders into a throwaway QueryClient and returns its
 * dehydrated state, which the page island hydrates so first paint has data.
 */
export async function prefetch(fill: (client: QueryClient, db: Db) => Promise<unknown>): Promise<DehydratedState> {
	const client = new QueryClient();
	await fill(client, getDb());
	return dehydrate(client);
}

import { QueryClient, queryOptions } from '@tanstack/react-query';
import { actions } from 'astro:actions';

/**
 * One QueryClient per browser tab. Astro islands are separate React roots, so a
 * module-level singleton is what lets them share a cache.
 */
let browserClient: QueryClient | undefined;

export function getQueryClient() {
	const make = () =>
		new QueryClient({
			defaultOptions: {
				queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 },
			},
		});
	if (typeof window === 'undefined') return make();
	return (browserClient ??= make());
}

/** Cache key roots. The server's live `changed` events name these scopes. */
export const keys = {
	people: ['people'] as const,
	person: (id: string) => ['people', id] as const,
	outings: ['outings'] as const,
	outingsRange: (from: number, to: number) => ['outings', 'range', from, to] as const,
	recentOutings: ['outings', 'recent'] as const,
	upcomingOutings: ['outings', 'upcoming'] as const,
	reminders: ['reminders'] as const,
	activeReminders: ['reminders', 'active'] as const,
	remindersRange: (from: number, to: number) => ['reminders', 'range', from, to] as const,
	stats: ['stats'] as const,
};

export const tzOffset = () => -new Date().getTimezoneOffset();

export const peopleQuery = () =>
	queryOptions({ queryKey: keys.people, queryFn: () => actions.people.list.orThrow({ includeArchived: false }) });

export const personQuery = (id: string) =>
	queryOptions({ queryKey: keys.person(id), queryFn: () => actions.people.get.orThrow({ id }) });

export const outingsRangeQuery = (from: number, to: number) =>
	queryOptions({ queryKey: keys.outingsRange(from, to), queryFn: () => actions.outings.range.orThrow({ from, to }) });

export const recentOutingsQuery = () =>
	queryOptions({ queryKey: keys.recentOutings, queryFn: () => actions.outings.recent.orThrow() });

export const upcomingOutingsQuery = () =>
	queryOptions({ queryKey: keys.upcomingOutings, queryFn: () => actions.outings.upcoming.orThrow() });

export const activeRemindersQuery = () =>
	queryOptions({ queryKey: keys.activeReminders, queryFn: () => actions.reminders.active.orThrow() });

export const remindersRangeQuery = (from: number, to: number) =>
	queryOptions({
		queryKey: keys.remindersRange(from, to),
		queryFn: () => actions.reminders.range.orThrow({ from, to }),
	});

export const statsQuery = () =>
	queryOptions({ queryKey: keys.stats, queryFn: () => actions.stats.get.orThrow({ tz: tzOffset() }) });

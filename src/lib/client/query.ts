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
	venues: ['venues'] as const,
	venue: (id: string) => ['venues', id] as const,
	venueSuggestions: ['venues', 'suggestions'] as const,
	settings: ['settings'] as const,
	/** Under `outings` so any date change re-runs open checks. */
	schedule: (input: ScheduleQueryInput) =>
		[
			'outings',
			'check',
			input.startsAt,
			input.endsAt ?? null,
			input.venueId ?? null,
			input.personId ?? null,
			input.excludeId ?? null,
			input.timeZone ?? null,
		] as const,
};

export type ScheduleQueryInput = {
	startsAt: number;
	endsAt?: number | null;
	venueId?: string | null;
	personId?: string | null;
	excludeId?: string | null;
	/** The zone the draft's times are in. */
	timeZone?: string | null;
	/** The viewer's zone, the fallback for dates saved without one. */
	viewerTimeZone?: string | null;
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

export const venuesQuery = () => queryOptions({ queryKey: keys.venues, queryFn: () => actions.venues.list.orThrow() });

export const venueQuery = (id: string) =>
	queryOptions({ queryKey: keys.venue(id), queryFn: () => actions.venues.get.orThrow({ id }) });

export const venueSuggestionsQuery = () =>
	queryOptions({ queryKey: keys.venueSuggestions, queryFn: () => actions.venues.suggestions.orThrow() });

export const settingsQuery = () =>
	queryOptions({ queryKey: keys.settings, queryFn: () => actions.settings.get.orThrow(), staleTime: 5 * 60_000 });

export const scheduleQuery = (input: ScheduleQueryInput) =>
	queryOptions({
		queryKey: keys.schedule(input),
		queryFn: () => actions.outings.check.orThrow(input),
		staleTime: 60_000,
		placeholderData: (previous) => previous,
	});

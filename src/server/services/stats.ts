import { sql } from 'drizzle-orm';
import { FUNNEL_STAGES, GHOSTED_BY, STAGES, type GhostedBy, type Source, type Stage } from '../../lib/domain';
import type { Db } from '../db';

export type Stats = {
	generatedAt: number;
	totals: {
		active: number;
		datingNow: number;
		datesThisMonth: number;
		datesLast30: number;
		avgRating: number | null;
		spendThisYear: number;
		/** Everyone ever added, archived included: the base for the ghost rates. */
		everyone: number;
		/** People in Ghosted by who went quiet; `unsaid` is nobody's said yet. */
		ghosted: Record<GhostedBy | 'unsaid', number>;
	};
	/** Ghosted comes split by who went quiet (an unsaid row only when there are any). */
	byStage: { stage: Stage; ghostedBy: GhostedBy | null; count: number }[];
	bySource: { source: Source; count: number; reachedDating: number }[];
	funnel: { stage: Stage; count: number }[];
	monthly: { month: string; dates: number; avgRating: number | null }[];
	topRated: { id: string; name: string; photoKey: string | null; stage: Stage; avgRating: number; dates: number }[];
	places: {
		/** Saved places. */
		saved: number;
		/** Places you've been to with more than one person (dates that happened). */
		shared: number;
		top: { id: string; name: string; area: string | null; dates: number; people: number; avgRating: number | null }[];
	};
};

const DATING_RANK = STAGES.find((s) => s.id === 'dating')!.rank;

/**
 * Aggregates for the dashboard. `tzOffsetMinutes` is the viewer's offset from UTC
 * (as returned by `-new Date().getTimezoneOffset()`), so months bucket in local time.
 */
export async function computeStats(db: Db, tzOffsetMinutes: number, now = Date.now()): Promise<Stats> {
	// Clamped integer: it is spliced into SQL as a literal.
	const shift = Math.max(-840, Math.min(840, Math.trunc(tzOffsetMinutes) || 0)) * 60;
	const local = (col: string) => sql.raw(`(${col} / 1000 + ${shift})`);
	const localNow = Math.floor(now / 1000) + shift;

	const [totals, byStage, bySource, funnelRows, monthly, topRated, placeTotals, topPlaces] = await Promise.all([
		db.get<{
			active: number;
			datingNow: number;
			datesThisMonth: number;
			datesLast30: number;
			avgRating: number | null;
			spendThisYear: number | null;
			ghostedThem: number;
			ghostedMe: number;
			ghostedUnsaid: number;
			everyone: number;
		}>(sql`
			select
				(select count(*) from people where archived_at is null and stage not in ('ghosted','ended')) as active,
				(select count(*) from people where archived_at is null and stage in ('dating','exclusive')) as datingNow,
				(select count(*) from outings where status != 'cancelled'
					and strftime('%Y-%m', ${local('starts_at')}, 'unixepoch') = strftime('%Y-%m', ${localNow}, 'unixepoch')) as datesThisMonth,
				(select count(*) from outings where status = 'done' and starts_at >= ${now - 30 * 86_400_000}) as datesLast30,
				(select round(avg(rating), 2) from outings where status = 'done' and rating is not null) as avgRating,
				(select sum(spend) from outings where status = 'done'
					and strftime('%Y', ${local('starts_at')}, 'unixepoch') = strftime('%Y', ${localNow}, 'unixepoch')) as spendThisYear,
				(select count(*) from people where stage = 'ghosted' and ghosted_by = 'them') as ghostedThem,
				(select count(*) from people where stage = 'ghosted' and ghosted_by = 'me') as ghostedMe,
				(select count(*) from people where stage = 'ghosted' and ghosted_by is null) as ghostedUnsaid,
				(select count(*) from people) as everyone
		`),
		db.all<{ stage: Stage; ghostedBy: GhostedBy | null; count: number }>(sql`
			select stage, case when stage = 'ghosted' then ghosted_by end as ghostedBy, count(*) as count
			from people where archived_at is null group by 1, 2
		`),
		db.all<{ source: Source; count: number; reachedDating: number }>(sql`
			select source, count(*) as count, sum(case when peak_rank >= ${DATING_RANK} then 1 else 0 end) as reachedDating
			from people group by source order by count desc
		`),
		db.all<{ rank: number; count: number }>(sql`
			select peak_rank as rank, count(*) as count from people group by peak_rank
		`),
		db.all<{ month: string; dates: number; avgRating: number | null }>(sql`
			select strftime('%Y-%m', ${local('starts_at')}, 'unixepoch') as month,
				count(*) as dates,
				round(avg(rating), 2) as avgRating
			from outings
			where status = 'done' and starts_at >= ${now - 366 * 86_400_000}
			group by month order by month
		`),
		db.all<{ id: string; name: string; photoKey: string | null; stage: Stage; avgRating: number; dates: number }>(sql`
			select p.id, p.name, p.photo_key as photoKey, p.stage as stage, round(avg(o.rating), 2) as avgRating, count(*) as dates
			from outings o join people p on p.id = o.person_id
			where o.status = 'done' and o.rating is not null and p.archived_at is null
			group by p.id order by avgRating desc, dates desc limit 5
		`),
		db.get<{ saved: number; shared: number }>(sql`
			select
				(select count(*) from venues) as saved,
				(select count(*) from (
					select venue_id from outings where venue_id is not null and status = 'done'
					group by venue_id having count(distinct person_id) >= 2
				)) as shared
		`),
		db.all<Stats['places']['top'][number]>(sql`
			select v.id, v.name, v.area, count(o.id) as dates, count(distinct o.person_id) as people,
				round(avg(o.rating), 2) as avgRating
			from venues v join outings o on o.venue_id = v.id and o.status = 'done'
			group by v.id order by dates desc, people desc, v.name limit 5
		`),
	]);

	const stageCounts = new Map(byStage.map((r) => [`${r.stage}:${r.ghostedBy ?? ''}`, r.count]));
	const countOf = (stage: Stage, ghostedBy: GhostedBy | null = null) => stageCounts.get(`${stage}:${ghostedBy ?? ''}`) ?? 0;
	const funnel = FUNNEL_STAGES.map((s) => ({
		stage: s.id,
		count: funnelRows.filter((r) => r.rank >= s.rank).reduce((sum, r) => sum + r.count, 0),
	}));

	return {
		generatedAt: now,
		totals: {
			active: totals?.active ?? 0,
			datingNow: totals?.datingNow ?? 0,
			datesThisMonth: totals?.datesThisMonth ?? 0,
			datesLast30: totals?.datesLast30 ?? 0,
			avgRating: totals?.avgRating ?? null,
			spendThisYear: totals?.spendThisYear ?? 0,
			everyone: totals?.everyone ?? 0,
			ghosted: { them: totals?.ghostedThem ?? 0, me: totals?.ghostedMe ?? 0, unsaid: totals?.ghostedUnsaid ?? 0 },
		},
		byStage: STAGES.flatMap((s): Stats['byStage'] => {
			if (s.id !== 'ghosted') return [{ stage: s.id, ghostedBy: null, count: countOf(s.id) }];
			const rows = GHOSTED_BY.map((g) => ({ stage: s.id, ghostedBy: g.id, count: countOf(s.id, g.id) }));
			const unsaid = countOf(s.id);
			return unsaid > 0 ? [...rows, { stage: s.id, ghostedBy: null, count: unsaid }] : rows;
		}),
		bySource,
		funnel,
		monthly: fillMonths(monthly, localNow),
		topRated,
		places: { saved: placeTotals?.saved ?? 0, shared: placeTotals?.shared ?? 0, top: topPlaces },
	};
}

/** Returns the last 12 months, oldest first, with zero rows for empty months. */
function fillMonths(rows: Stats['monthly'], localNowSeconds: number): Stats['monthly'] {
	const byMonth = new Map(rows.map((r) => [r.month, r]));
	const cursor = new Date(localNowSeconds * 1000);
	const out: Stats['monthly'] = [];
	for (let i = 11; i >= 0; i--) {
		const d = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() - i, 1));
		const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
		out.push(byMonth.get(key) ?? { month: key, dates: 0, avgRating: null });
	}
	return out;
}

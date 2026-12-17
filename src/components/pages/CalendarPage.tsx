import { useQuery, useQueryClient, type DehydratedState } from '@tanstack/react-query';
import { addMonths, format, isSameMonth, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/app/AppShell';
import { useQuickActions } from '@/components/app/QuickActions';
import { DayAgenda } from '@/components/calendar/DayAgenda';
import { MonthGrid } from '@/components/calendar/MonthGrid';
import {
	defaultDayFor,
	gridRange,
	groupByDay,
	monthKey,
	NO_ITEMS,
	noonOf,
	parseDayKey,
	parseMonthParam,
	plural,
	useMediaQuery,
} from '@/components/calendar/month';
import { Button } from '@/components/ui/button';
import { dayKey } from '@/lib/client/format';
import { outingsRangeQuery, remindersRangeQuery } from '@/lib/client/query';

/** Month from `?month=YYYY-MM` (else this month); the day from history state if it's still in that month. */
function initialDay() {
	const now = new Date();
	const month = parseMonthParam(new URLSearchParams(window.location.search).get('month')) ?? startOfMonth(now);
	const saved = parseDayKey(window.history.state?.calendarDay);
	return saved && isSameMonth(saved, month) ? saved : defaultDayFor(month, now);
}

export default function CalendarPage({ state }: { state?: DehydratedState }) {
	// The selected day is the only state; the visible month is always the one it sits in.
	const [selected, setSelected] = useState(initialDay);
	const key = dayKey(selected);

	// Keep the month in the URL (and the day in history state) so reload and back land here again.
	useEffect(() => {
		const url = new URL(window.location.href);
		const month = monthKey(selected);
		if (month === monthKey(new Date())) url.searchParams.delete('month');
		else url.searchParams.set('month', month);
		window.history.replaceState({ ...window.history.state, calendarDay: key }, '', url);
	}, [key]); // `key` identifies `selected`

	const title = format(selected, 'MMMM yyyy');
	const nav = <MonthNav selected={selected} onChange={setSelected} />;

	return (
		<AppShell active="calendar" state={state} title={title} titleOnMobile={false} actions={nav}>
			{/* Phones get a tighter heading so the month and its arrows share one row. */}
			<div className="mb-4 flex items-center justify-between gap-2 md:hidden">
				<h1 className="font-display min-w-0 text-[1.75rem] leading-none tracking-[0.02em] uppercase">{title}</h1>
				{nav}
			</div>
			<Calendar selected={selected} onSelect={setSelected} />
		</AppShell>
	);
}

function MonthNav({ selected, onChange }: { selected: Date; onChange: (day: Date) => void }) {
	const now = new Date();
	const onToday = dayKey(selected) === dayKey(now);
	const go = (delta: number) => onChange(defaultDayFor(addMonths(startOfMonth(selected), delta), now));
	return (
		<div className="flex shrink-0 items-center gap-1 md:mr-2">
			<Button variant="outline" size="icon" className="bg-card" aria-label="Previous month" onClick={() => go(-1)}>
				<ChevronLeft className="size-5" />
			</Button>
			<Button variant="outline" className="bg-card px-3" disabled={onToday} onClick={() => onChange(defaultDayFor(now, now))}>
				Today
			</Button>
			<Button variant="outline" size="icon" className="bg-card" aria-label="Next month" onClick={() => go(1)}>
				<ChevronRight className="size-5" />
			</Button>
		</div>
	);
}

function Calendar({ selected, onSelect }: { selected: Date; onSelect: (day: Date) => void }) {
	const quick = useQuickActions();
	const desktop = useMediaQuery('(min-width: 48rem)');
	const year = selected.getFullYear();
	const m = selected.getMonth();
	const month = useMemo(() => new Date(year, m, 1), [year, m]);
	const range = useMemo(() => gridRange(month), [month]);

	const outings = useQuery(outingsRangeQuery(range.from, range.to));
	const reminders = useQuery(remindersRangeQuery(range.from, range.to));
	const loading = outings.isPending || reminders.isPending;
	const failed = outings.isError || reminders.isError;
	const byDay = useMemo(() => groupByDay(outings.data, reminders.data), [outings.data, reminders.data]);

	usePrefetchNeighbours(month, !loading);

	const plan = (day: Date) => {
		onSelect(day);
		quick.openOuting({ day: noonOf(day) });
	};

	return (
		<div className="grid gap-x-8 gap-y-7 xl:grid-cols-[minmax(0,1fr)_18rem] xl:items-start">
			<div className="flex min-w-0 flex-col gap-3">
				{failed && (
					<div role="alert" className="bg-card flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3">
						<p className="text-sm text-pretty">Couldn't open the diary for {format(month, 'MMMM')}. Check the connection and try again.</p>
						<Button
							size="sm"
							variant="outline"
							onClick={() => {
								void outings.refetch();
								void reminders.refetch();
							}}
						>
							Try again
						</Button>
					</div>
				)}
				<MonthGrid
					month={month}
					selected={selected}
					byDay={byDay}
					loading={loading}
					compact={!desktop}
					onSelect={onSelect}
					onPlan={plan}
					onOpenOuting={(outing) => quick.openOuting({ outing })}
				/>
				<MonthSummary month={month} outings={outings.data} loading={loading || failed} />
			</div>
			<DayAgenda
				day={selected}
				items={byDay.get(dayKey(selected)) ?? NO_ITEMS}
				status={loading ? 'loading' : failed ? 'error' : 'ready'}
				onPlan={plan}
				className="xl:sticky xl:top-8"
			/>
		</div>
	);
}

function MonthSummary({
	month,
	outings,
	loading,
}: {
	month: Date;
	outings?: { startsAt: number; status: string }[];
	loading: boolean;
}) {
	if (loading) return <p className="text-muted-foreground h-5 text-sm" aria-hidden />;
	const now = Date.now();
	const inMonth = (outings ?? []).filter((o) => isSameMonth(o.startsAt, month) && o.status !== 'cancelled');
	const ahead = inMonth.filter((o) => o.status === 'planned' && o.startsAt > now).length;
	const name = format(month, 'MMMM');
	const isPast = startOfMonth(now) > month;
	let line: string;
	if (inMonth.length === 0) line = isPast ? `No dates in ${name}. A quiet one.` : `Nothing in the diary for ${name} yet.`;
	else line = `${plural(inMonth.length, 'date')} in ${name}${ahead ? `, ${ahead} still to come` : ''}.`;
	return <p className="text-muted-foreground text-sm">{line}</p>;
}

/** Warms the months either side so the arrows feel instant. */
function usePrefetchNeighbours(month: Date, enabled: boolean) {
	const client = useQueryClient();
	useEffect(() => {
		if (!enabled) return;
		for (const delta of [-1, 1]) {
			const { from, to } = gridRange(addMonths(month, delta));
			client.query(outingsRangeQuery(from, to)).catch(() => undefined);
			client.query(remindersRangeQuery(from, to)).catch(() => undefined);
		}
	}, [client, month, enabled]);
}

import { useQuery, type DehydratedState } from '@tanstack/react-query';
import { format, parse } from 'date-fns';
import { ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts';
import { AppShell } from '@/components/app/AppShell';
import { MatchRating } from '@/components/rolodex/MatchRating';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import { StageTag } from '@/components/rolodex/StageTag';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { sourceLabel, stageLabel, stageMeta } from '@/lib/domain';
import { money, shareOf } from '@/lib/client/format';
import { statsQuery } from '@/lib/client/query';
import { cn } from '@/lib/utils';
import type { Stats } from '@/server/services/stats';

export default function StatsPage({ state }: { state?: DehydratedState }) {
	return (
		<AppShell active="stats" title="Stats" state={state}>
			<StatsView />
		</AppShell>
	);
}

function StatsView() {
	const { data, isPending, isError } = useQuery(statsQuery());

	if (isPending) {
		return (
			<div className="grid gap-4">
				<Skeleton className="h-24 rounded-md" />
				<div className="grid gap-4 lg:grid-cols-2">
					<Skeleton className="h-72 rounded-md" />
					<Skeleton className="h-72 rounded-md" />
				</div>
			</div>
		);
	}
	if (isError || !data) {
		return <p className="text-muted-foreground">Couldn't crunch the numbers just now. Try again in a moment.</p>;
	}

	const everDated = data.monthly.some((m) => m.dates > 0);

	return (
		<div className="flex flex-col gap-6">
			<Kpis stats={data} />
			{!everDated && (
				<p className="bg-card text-muted-foreground rounded-md border px-4 py-3 text-sm text-pretty">
					No dates logged in the last year. The charts fill in as you mark dates as happened.
				</p>
			)}
			<div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-2">
				<DatesPerMonth stats={data} />
				<RatingByMonth stats={data} />
				<Funnel stats={data} />
				<Sources stats={data} />
				<StandingNow stats={data} />
				<BestDates stats={data} />
				<UsualSpots stats={data} />
			</div>
			<p className="text-muted-foreground text-xs">Updated {format(data.generatedAt, 'HH:mm')}. Numbers refresh a few minutes after changes.</p>
		</div>
	);
}

function Kpis({ stats }: { stats: Stats }) {
	const t = stats.totals;
	const tiles: { label: string; value: ReactNode; note?: ReactNode }[] = [
		{ label: 'Dates this month', value: t.datesThisMonth, note: `Planned or happened · ${t.datesLast30} in the last 30 days` },
		{
			label: 'Average date',
			value: t.avgRating ? (
				<span className="inline-flex items-center gap-2">
					<MatchRating value={Math.round(t.avgRating)} matchClassName="h-4 w-1.5" />
					{t.avgRating.toFixed(1)}
				</span>
			) : (
				'—'
			),
			note: t.avgRating ? 'Out of five matches' : 'Rate a date to start',
		},
		{ label: 'Seeing now', value: t.datingNow, note: `${t.active} in play` },
		{ label: 'Spent this year', value: money(t.spendThisYear), note: 'On dates marked as happened' },
		{ label: 'They ghosted', value: shareOf(t.ghosted.them, t.everyone), note: 'Of everyone in the book' },
		{
			label: 'You ghosted',
			value: shareOf(t.ghosted.me, t.everyone),
			note: t.ghosted.unsaid > 0 ? `${t.ghosted.unsaid} more in Ghosted, not said who` : 'Of everyone in the book',
		},
	];
	// A ledger, like Today's numbers: label left, figure right, hairline rows.
	return (
		<dl className="bg-card grid rounded-md border sm:grid-cols-2 sm:gap-x-8 sm:px-4 lg:grid-cols-3">
			{tiles.map((tile) => (
				<div key={tile.label} className="flex items-baseline justify-between gap-4 border-b px-4 py-3 last:border-b-0 sm:px-0 sm:[&:nth-last-child(-n+2)]:border-b-0 lg:[&:nth-last-child(-n+3)]:border-b-0">
					<dt className="min-w-0">
						<span className="text-muted-foreground block text-sm">{tile.label}</span>
						{tile.note && <span className="text-muted-foreground/80 block text-xs">{tile.note}</span>}
					</dt>
					<dd className="shrink-0 text-xl font-semibold">{tile.value}</dd>
				</div>
			))}
		</dl>
	);
}

function ChartCard({
	title,
	description,
	table,
	children,
	className,
}: {
	title: string;
	description: string;
	table?: ReactNode;
	children: ReactNode;
	className?: string;
}) {
	// Sections sit on the ground under their heads, separated by a hairline, not boxed.
	return (
		<section className={cn('flex flex-col border-t pt-5', className)}>
			<h2 className="font-display text-xl tracking-[0.05em] uppercase">{title}</h2>
			<p className="text-muted-foreground mt-0.5 mb-4 text-sm">{description}</p>
			<div className="flex-1">{children}</div>
			{table && (
				<details className="group mt-3 text-sm">
					<summary className="text-muted-foreground hover:text-foreground flex w-fit cursor-pointer list-none items-center gap-1 py-1 font-medium [&::-webkit-details-marker]:hidden">
						<ChevronRight className="size-4 transition-transform duration-150 group-open:rotate-90" aria-hidden />
						See the numbers
					</summary>
					<div className="bg-card mt-2 overflow-x-auto rounded-md border px-3 py-1">{table}</div>
				</details>
			)}
		</section>
	);
}

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
	return (
		<table className="w-full text-sm">
			<thead>
				<tr className="text-muted-foreground text-left">
					{head.map((h, i) => (
						<th key={h} scope="col" className={cn('py-1 pr-3 font-medium', i > 0 && 'text-right')}>
							{h}
						</th>
					))}
				</tr>
			</thead>
			<tbody className="divide-y">
				{rows.map((r) => (
					<tr key={String(r[0])}>
						{r.map((cell, i) => (
							<td key={i} className={cn('py-1.5 pr-3', i > 0 && 'text-right tabular')}>
								{cell}
							</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}

const monthName = (key: string, pattern = 'MMM') => format(parse(key, 'yyyy-MM', new Date()), pattern);

const datesConfig = { dates: { label: 'Dates', color: 'var(--chart-accent)' } } satisfies ChartConfig;
const ratingConfig = { avgRating: { label: 'Average rating', color: 'var(--chart-line)' } } satisfies ChartConfig;

function DatesPerMonth({ stats }: { stats: Stats }) {
	const data = stats.monthly.map((m) => ({ ...m, label: monthName(m.month) }));
	return (
		<ChartCard
			title="Dates per month"
			description="Dates that happened, over the last twelve months."
			table={<DataTable head={['Month', 'Dates']} rows={stats.monthly.map((m) => [monthName(m.month, 'MMMM yyyy'), m.dates])} />}
		>
			<ChartContainer config={datesConfig} className="aspect-auto h-56 w-full">
				<BarChart data={data} margin={{ top: 20, right: 4, left: -24, bottom: 0 }} accessibilityLayer>
					<CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
					<XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={8} />
					<YAxis allowDecimals={false} tickLine={false} axisLine={false} width={44} />
					<ChartTooltip
						cursor={{ fill: 'var(--muted)' }}
						content={
							<ChartTooltipContent
								labelFormatter={(_, payload) => {
									const month = payload?.[0]?.payload?.month as string | undefined;
									return month ? monthName(month, 'MMMM yyyy') : '';
								}}
							/>
						}
					/>
					<Bar dataKey="dates" fill="var(--color-dates)" radius={[4, 4, 0, 0]} maxBarSize={24} />
				</BarChart>
			</ChartContainer>
		</ChartCard>
	);
}

function RatingByMonth({ stats }: { stats: Stats }) {
	const data = stats.monthly.map((m) => ({ ...m, label: monthName(m.month) }));
	const rated = stats.monthly.filter((m) => m.avgRating != null);
	return (
		<ChartCard
			title="How they went"
			description="Average rating out of five, by month. Gaps are months with nothing rated."
			table={
				<DataTable
					head={['Month', 'Average']}
					rows={stats.monthly.map((m) => [monthName(m.month, 'MMMM yyyy'), m.avgRating == null ? '—' : m.avgRating.toFixed(1)])}
				/>
			}
		>
			{rated.length === 0 ? (
				<p className="text-muted-foreground grid h-56 place-items-center text-sm">Nothing rated yet.</p>
			) : (
				<ChartContainer config={ratingConfig} className="aspect-auto h-56 w-full">
					<LineChart data={data} margin={{ top: 12, right: 12, left: -24, bottom: 0 }} accessibilityLayer>
						<CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="0" />
						<XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" minTickGap={8} />
						<YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tickLine={false} axisLine={false} width={44} />
						<ChartTooltip
							cursor={{ stroke: 'var(--border)' }}
							content={
								<ChartTooltipContent
									labelFormatter={(_, payload) => {
										const month = payload?.[0]?.payload?.month as string | undefined;
										return month ? monthName(month, 'MMMM yyyy') : '';
									}}
								/>
							}
						/>
						<Line
							dataKey="avgRating"
							type="monotone"
							stroke="var(--color-avgRating)"
							strokeWidth={2}
							strokeLinecap="round"
							strokeLinejoin="round"
							connectNulls={false}
							dot={{ r: 4, fill: 'var(--color-avgRating)', stroke: 'var(--card)', strokeWidth: 2 }}
							activeDot={{ r: 6, fill: 'var(--color-avgRating)', stroke: 'var(--card)', strokeWidth: 2 }}
						/>
					</LineChart>
				</ChartContainer>
			)}
		</ChartCard>
	);
}

/** Name, bar and figure per row, bars on one baseline. One hue; the track is a lighter step of it. */
function MeterRow({
	label,
	value,
	max,
	fill,
	figure,
}: {
	label: ReactNode;
	value: number;
	max: number;
	/** Part of `value` drawn in the accent; the rest shows as track. Defaults to all of it. */
	fill?: number;
	figure: ReactNode;
}) {
	const total = max > 0 ? (value / max) * 100 : 0;
	const filled = max > 0 ? ((fill ?? value) / max) * 100 : 0;
	return (
		<li className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 py-2 sm:grid-cols-[8.5rem_1fr_auto]">
			<span className="min-w-0 truncate text-sm font-medium">{label}</span>
			<span className="relative h-2.5" aria-hidden>
				<span className="bg-chart-track absolute inset-y-0 left-0 rounded-full" style={{ width: `${total}%` }} />
				<span className="bg-chart-accent absolute inset-y-0 left-0 rounded-full" style={{ width: `${filled}%` }} />
			</span>
			<span className="text-right text-sm tabular">{figure}</span>
		</li>
	);
}

function Funnel({ stats }: { stats: Stats }) {
	const top = stats.funnel[0]?.count ?? 0;
	return (
		<ChartCard
			title="The funnel"
			description="Everyone who ever reached each stage, from first match onwards."
			table={
				<DataTable
					head={['Stage', 'People', 'Of matches']}
					rows={stats.funnel.map((f) => [stageMeta(f.stage).label, f.count, top ? `${Math.round((f.count / top) * 100)}%` : '—'])}
				/>
			}
		>
			<ul className="divide-y">
				{stats.funnel.map((f) => (
					<MeterRow
						key={f.stage}
						label={<StageTag stage={f.stage} />}
						value={f.count}
						max={top}
						figure={
							<>
								<span className="font-semibold">{f.count}</span>
								<span className="text-muted-foreground ml-2 inline-block w-10">{top ? `${Math.round((f.count / top) * 100)}%` : '—'}</span>
							</>
						}
					/>
				))}
			</ul>
		</ChartCard>
	);
}

function Sources({ stats }: { stats: Stats }) {
	const max = Math.max(0, ...stats.bySource.map((s) => s.count));
	return (
		<ChartCard
			title="Where they come from"
			description="People by where you met. The solid part got as far as a date."
			table={
				<DataTable
					head={['Met via', 'People', 'Got to a date']}
					rows={stats.bySource.map((s) => [sourceLabel(s.source), s.count, s.reachedDating])}
				/>
			}
		>
			{stats.bySource.length === 0 ? (
				<p className="text-muted-foreground text-sm">Nobody yet.</p>
			) : (
				<ul className="divide-y">
					{stats.bySource.map((s) => (
						<MeterRow
							key={s.source}
							label={sourceLabel(s.source)}
							value={s.count}
							fill={s.reachedDating}
							max={max}
							figure={
								<>
									<span className="font-semibold">{s.reachedDating}</span>
									<span className="text-muted-foreground"> of {s.count}</span>
								</>
							}
						/>
					))}
				</ul>
			)}
		</ChartCard>
	);
}

function StandingNow({ stats }: { stats: Stats }) {
	const total = stats.byStage.reduce((sum, s) => sum + s.count, 0);
	const max = Math.max(0, ...stats.byStage.map((s) => s.count));
	return (
		<ChartCard
			title="Where everyone stands"
			description="Everyone in the book right now, archived people aside."
			table={
				<DataTable
					head={['Stage', 'People', 'Share']}
					rows={stats.byStage.map((s) => [
						s.stage === 'ghosted' && !s.ghostedBy ? 'Ghosted, not said who' : stageLabel(s.stage, s.ghostedBy),
						s.count,
						total ? `${Math.round((s.count / total) * 100)}%` : '—',
					])}
				/>
			}
		>
			<ul className="divide-y">
				{stats.byStage.map((s) => (
					<MeterRow
						key={`${s.stage}:${s.ghostedBy ?? ''}`}
						label={
							s.stage === 'ghosted' && !s.ghostedBy ? (
								<span className="inline-flex items-center gap-2">
									<StageTag stage={s.stage} />
									<span className="text-muted-foreground text-sm">not said who</span>
								</span>
							) : (
								<StageTag stage={s.stage} ghostedBy={s.ghostedBy} />
							)
						}
						value={s.count}
						max={max}
						figure={
							<>
								<span className="font-semibold">{s.count}</span>
								<span className="text-muted-foreground ml-2 inline-block w-10">{total ? `${Math.round((s.count / total) * 100)}%` : '—'}</span>
							</>
						}
					/>
				))}
			</ul>
		</ChartCard>
	);
}

function BestDates({ stats }: { stats: Stats }) {
	return (
		<ChartCard title="Best company" description="Highest average rating across dates that happened.">
			{stats.topRated.length === 0 ? (
				<p className="text-muted-foreground text-sm">Rate a few dates and the leaderboard appears.</p>
			) : (
				<ol className="divide-y">
					{stats.topRated.map((p) => (
						<li key={p.id}>
							<a href={`/people/${p.id}`} className="hover:bg-muted/60 -mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors">
								<PersonAvatar name={p.name} photoKey={p.photoKey} size="sm" stage={p.stage} />
								<span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
								<MatchRating value={Math.round(p.avgRating)} matchClassName="h-4 w-1.5" />
								<span className="text-muted-foreground w-24 text-right text-sm tabular">
									{p.avgRating.toFixed(1)} · {p.dates} {p.dates === 1 ? 'date' : 'dates'}
								</span>
							</a>
						</li>
					))}
				</ol>
			)}
		</ChartCard>
	);
}

function UsualSpots({ stats }: { stats: Stats }) {
	// Stats cached before places existed have no `places`; they expire within minutes.
	const places = stats.places;
	if (!places) return null;
	const summary = places.saved
		? `${places.saved} saved ${places.saved === 1 ? 'place' : 'places'}${
				places.shared ? `, ${places.shared} you've been to with more than one person` : ''
			}.`
		: 'The places you keep going back to.';
	// Counted like Best company: only dates that happened.
	return (
		<ChartCard title="Usual spots" description={`${summary} Counting dates that happened.`}>
			{places.top.length === 0 ? (
				<p className="text-muted-foreground text-sm">Pick a place when you plan a date. Once a few have happened, your regulars show up here.</p>
			) : (
				<ol className="divide-y">
					{places.top.map((p) => (
						<li key={p.id}>
							<a href={`/places/${p.id}`} className="hover:bg-muted/60 -mx-2 flex items-center gap-3 rounded-md px-2 py-2 transition-colors">
								<span className="min-w-0 flex-1">
									<span className="block truncate font-medium">{p.name}</span>
									{p.area && <span className="text-muted-foreground block truncate text-xs">{p.area}</span>}
								</span>
								<span className="w-14 shrink-0">
									{p.avgRating ? <MatchRating value={Math.round(p.avgRating)} matchClassName="h-4 w-1.5" /> : null}
								</span>
								<span className="text-muted-foreground shrink-0 text-right text-sm whitespace-nowrap tabular">
									{p.dates} {p.dates === 1 ? 'date' : 'dates'} · {p.people} {p.people === 1 ? 'person' : 'people'}
								</span>
							</a>
						</li>
					))}
				</ol>
			)}
		</ChartCard>
	);
}

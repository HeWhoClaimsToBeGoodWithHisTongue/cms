import { useQuery, type DehydratedState } from '@tanstack/react-query';
import {
	columnFilteringFeature,
	createColumnHelper,
	createFilteredRowModel,
	createSortedRowModel,
	filterFn_arrIncludesSome,
	filterFn_includesString,
	globalFilteringFeature,
	rowSortingFeature,
	sortFn_alphanumeric,
	sortFn_basic,
	tableFeatures,
	useTable,
	type SortingState,
} from '@tanstack/react-table';
import { actions } from 'astro:actions';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, UserPlus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AppShell } from '@/components/app/AppShell';
import { useQuickActions } from '@/components/app/QuickActions';
import { PeoplePlacesSwitch } from '@/components/places/PeoplePlacesSwitch';
import { MatchRating } from '@/components/rolodex/MatchRating';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { STAGES, sourceLabel, stageLabel, type Stage } from '@/lib/domain';
import { dayLabel, daysSince, sinceLabel } from '@/lib/client/format';
import { keys, peopleQuery, upcomingOutingsQuery } from '@/lib/client/query';
import { TONE_SWATCH } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { Person } from '@/server/db/schema';

export default function PeoplePage({ state }: { state?: DehydratedState }) {
	return (
		<AppShell active="people" title="People" titleOnMobile={false} state={state}>
			<People />
		</AppShell>
	);
}

type Row = Person & {
	stageOrder: number;
	since: number;
	overdue: boolean;
	nextDate: number | null;
	search: string;
};

const features = tableFeatures({
	rowSortingFeature,
	columnFilteringFeature,
	globalFilteringFeature,
	sortedRowModel: createSortedRowModel(),
	filteredRowModel: createFilteredRowModel(),
	sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
	filterFns: { includesString: filterFn_includesString, arrIncludesSome: filterFn_arrIncludesSome },
});

const helper = createColumnHelper<typeof features, Row>();

const columns = helper.columns([
	helper.accessor('name', { id: 'name', header: 'Name', sortFn: 'alphanumeric' }),
	helper.accessor('stageOrder', {
		id: 'stage',
		header: 'Stage',
		sortFn: 'basic',
		filterFn: (row, _id, value: Stage[]) => !value?.length || value.includes(row.original.stage),
	}),
	helper.accessor((r) => sourceLabel(r.source), { id: 'source', header: 'Met via', sortFn: 'alphanumeric' }),
	helper.accessor((r) => r.vibe ?? 0, { id: 'vibe', header: 'Spark', sortFn: 'basic', sortDescFirst: true }),
	helper.accessor('since', { id: 'since', header: 'Last talked', sortFn: 'basic' }),
	helper.accessor((r) => r.nextDate ?? Number.MAX_SAFE_INTEGER, { id: 'next', header: 'Next date', sortFn: 'basic' }),
	helper.accessor('search', { id: 'search', header: '', enableSorting: false }),
]);

const SORTS: { id: string; label: string; desc: boolean }[] = [
	{ id: 'stage', label: 'Pipeline order', desc: false },
	{ id: 'since', label: 'Longest silence', desc: true },
	{ id: 'next', label: 'Next date', desc: false },
	{ id: 'vibe', label: 'Most spark', desc: true },
	{ id: 'name', label: 'Name', desc: false },
];

const EMPTY: Row[] = [];

function People() {
	const quick = useQuickActions();
	const [showArchived, setShowArchived] = useState(false);
	const active = useQuery(peopleQuery());
	const archived = useQuery({
		queryKey: [...keys.people, 'archived'],
		queryFn: async () => (await actions.people.list.orThrow({ includeArchived: true })).filter((p) => p.archivedAt),
		enabled: showArchived,
	});
	const upcoming = useQuery(upcomingOutingsQuery());

	const source = showArchived ? archived : active;
	const now = Date.now();

	const rows = useMemo<Row[]>(() => {
		if (!source.data) return EMPTY;
		const next = new Map<string, number>();
		for (const o of upcoming.data ?? []) {
			if (o.startsAt >= now && !next.has(o.personId)) next.set(o.personId, o.startsAt);
		}
		return source.data.map((p) => {
			const since = daysSince(p.lastContactedAt ?? p.createdAt, now) ?? 0;
			return {
				...p,
				stageOrder: STAGES.findIndex((s) => s.id === p.stage),
				since,
				overdue: Boolean(p.nudgeEveryDays && since >= p.nudgeEveryDays && !['ghosted', 'ended'].includes(p.stage)),
				nextDate: next.get(p.id) ?? null,
				search: [p.name, p.nickname, sourceLabel(p.source), ...p.tags, p.notes].filter(Boolean).join(' '),
			};
		});
		// `now` is deliberately excluded: recomputing every render would churn the row model.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [source.data, upcoming.data]);

	const [sorting, setSorting] = useState<SortingState>([{ id: 'stage', desc: false }]);
	const [globalFilter, setGlobalFilter] = useState('');
	const [stages, setStages] = useState<Stage[]>([]);
	const columnFilters = useMemo(() => (stages.length ? [{ id: 'stage', value: stages }] : []), [stages]);

	const table = useTable({
		features,
		columns,
		data: rows,
		getRowId: (r) => r.id,
		state: { sorting, globalFilter, columnFilters },
		onSortingChange: setSorting,
		onGlobalFilterChange: setGlobalFilter,
		globalFilterFn: 'includesString',
		getColumnCanGlobalFilter: (column) => column.id === 'search',
	});

	const visible = table.getRowModel().rows;
	const counts = useMemo(() => {
		const c = new Map<Stage, number>();
		for (const r of rows) c.set(r.stage, (c.get(r.stage) ?? 0) + 1);
		return c;
	}, [rows]);

	const toggleStage = (id: Stage) =>
		setStages((current) => (current.includes(id) ? current.filter((s) => s !== id) : [...current, id]));

	const sortValue = sorting[0]?.id ?? 'stage';

	return (
		<div className="flex flex-col gap-4">
			<PeoplePlacesSwitch active="people" className="md:hidden" />
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
				<div className="relative flex-1">
					<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<Input
						type="search"
						value={globalFilter}
						onChange={(e) => setGlobalFilter(e.target.value)}
						placeholder="Search names, tags, notes"
						aria-label="Search people"
						className="bg-card pl-9"
					/>
				</div>
				<div className="flex items-center gap-2">
					<Select
						value={sortValue}
						onValueChange={(id) => setSorting([{ id, desc: SORTS.find((s) => s.id === id)?.desc ?? false }])}
					>
						<SelectTrigger className="bg-card min-w-44 flex-1 md:hidden" aria-label="Sort people">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{SORTS.map((s) => (
								<SelectItem key={s.id} value={s.id}>
									{s.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Button
						variant={showArchived ? 'secondary' : 'outline'}
						aria-pressed={showArchived}
						onClick={() => setShowArchived((v) => !v)}
						className={cn(!showArchived && 'bg-card')}
					>
						{showArchived ? 'Showing archived' : 'Archived'}
					</Button>
				</div>
			</div>

			<div
				role="group"
				aria-label="Filter by stage"
				className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
			>
				{STAGES.map((s) => {
					const on = stages.includes(s.id);
					return (
						<button
							key={s.id}
							type="button"
							aria-pressed={on}
							onClick={() => toggleStage(s.id)}
							className={cn(
								'flex h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors',
								on ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted',
							)}
						>
							<span className={cn('size-2.5 rounded-full', TONE_SWATCH[s.tone])} aria-hidden />
							{s.label}
							<span className={cn('tabular', on ? 'opacity-80' : 'text-muted-foreground')}>{counts.get(s.id) ?? 0}</span>
						</button>
					);
				})}
				{stages.length > 0 && (
					<button
						type="button"
						onClick={() => setStages([])}
						className="text-muted-foreground hover:text-foreground flex h-9 shrink-0 items-center gap-1 px-2 text-sm font-medium"
					>
						<X className="size-4" /> Clear
					</button>
				)}
			</div>

			{source.isPending ? (
				<Skeleton className="h-96 rounded-md" />
			) : rows.length === 0 ? (
				<div className="bg-card rounded-md border px-6 py-12 text-center">
					<p className="font-display text-2xl tracking-[0.03em] uppercase">
						{showArchived ? 'Nothing archived' : 'The book is empty'}
					</p>
					<p className="text-muted-foreground mx-auto mt-2 max-w-[40ch] text-pretty">
						{showArchived
							? "People you archive land here, out of the way but not forgotten."
							: 'Add the first name. Details can wait.'}
					</p>
					{!showArchived && (
						<Button className="mt-4 gap-2" onClick={() => quick.openPerson()}>
							<UserPlus /> Add someone
						</Button>
					)}
				</div>
			) : visible.length === 0 ? (
				<div className="bg-card rounded-md border px-6 py-10 text-center">
					<p className="text-muted-foreground">
						Nobody matches{globalFilter ? ` “${globalFilter}”` : ' those filters'}.
					</p>
					<Button
						variant="outline"
						className="mt-3"
						onClick={() => {
							setGlobalFilter('');
							setStages([]);
						}}
					>
						Clear search and filters
					</Button>
				</div>
			) : (
				<>
					{/* Phone: a list driven by the same row model. */}
					<ul className="bg-card divide-y rounded-md border md:hidden">
						{visible.map(({ original: p }) => (
							<li key={p.id}>
								<a href={`/people/${p.id}`} className="active:bg-muted flex items-center gap-3 px-4 py-3">
									<PersonAvatar name={p.name} photoKey={p.photoKey} stage={p.stage} />
									<span className="min-w-0 flex-1">
										<span className="flex items-center gap-2">
											<span className="truncate font-semibold">{p.name}</span>
										</span>
										<span className="text-muted-foreground block truncate text-sm">
											{stageLabel(p.stage, p.ghostedBy)} · {p.nextDate ? `Next date ${dayLabel(p.nextDate)}` : sourceLabel(p.source)}
										</span>
									</span>
									<span
										className={cn(
											'w-10 text-right text-sm font-semibold tabular',
											p.overdue ? 'text-destructive' : 'text-muted-foreground',
										)}
									>
										{sinceLabel(p.lastContactedAt ?? p.createdAt, now)}
									</span>
								</a>
							</li>
						))}
					</ul>

					{/* Desktop: the sortable table. */}
					<div className="bg-card hidden overflow-hidden rounded-md border md:block">
						<table className="w-full text-sm">
							<thead className="bg-muted/50 border-b">
								<tr>
									{table
										.getHeaderGroups()[0]
										.headers.filter((h) => h.column.id !== 'search')
										.map((header) => {
											const sorted = header.column.getIsSorted();
											const right = header.column.id === 'since';
											return (
												<th
													key={header.id}
													scope="col"
													aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
													className={cn('h-11 px-3 font-semibold first:pl-4 last:pr-4', right ? 'text-right' : 'text-left')}
												>
													<button
														type="button"
														onClick={header.column.getToggleSortingHandler()}
														className={cn(
															'hover:text-foreground text-muted-foreground inline-flex items-center gap-1.5 rounded-sm',
															sorted && 'text-foreground',
														)}
													>
														{String(header.column.columnDef.header)}
														{sorted === 'asc' ? (
															<ArrowUp className="size-3.5" />
														) : sorted === 'desc' ? (
															<ArrowDown className="size-3.5" />
														) : (
															<ArrowUpDown className="size-3.5 opacity-40" />
														)}
													</button>
												</th>
											);
										})}
								</tr>
							</thead>
							<tbody className="divide-y">
								{visible.map(({ original: p }) => (
									<tr
										key={p.id}
										className="hover:bg-muted/50 cursor-pointer transition-colors"
										onClick={(e) => {
											if ((e.target as HTMLElement).closest('a')) return;
											window.location.assign(`/people/${p.id}`);
										}}
									>
										<td className="py-2.5 pr-3 pl-4">
											<a href={`/people/${p.id}`} className="flex items-center gap-3 rounded-sm">
												<PersonAvatar name={p.name} photoKey={p.photoKey} stage={p.stage} size="sm" />
												<span className="min-w-0">
													<span className="block truncate font-semibold">{p.name}</span>
													{p.tags.length > 0 && (
														<span className="text-muted-foreground block truncate text-xs">{p.tags.slice(0, 3).join(' · ')}</span>
													)}
												</span>
											</a>
										</td>
										<td className="px-3 font-medium">{stageLabel(p.stage, p.ghostedBy)}</td>
										<td className="text-muted-foreground px-3">{sourceLabel(p.source)}</td>
										<td className="px-3">
											{p.vibe ? <MatchRating value={p.vibe} label="Spark" matchClassName="h-4 w-1.5" /> : <span className="text-muted-foreground">—</span>}
										</td>
										<td
											className={cn(
												'px-3 text-right font-semibold tabular',
												p.overdue ? 'text-destructive' : 'text-muted-foreground',
											)}
										>
											{sinceLabel(p.lastContactedAt ?? p.createdAt, now)}
										</td>
										<td className="px-3 pr-4">{p.nextDate ? dayLabel(p.nextDate) : <span className="text-muted-foreground">—</span>}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<p className="text-muted-foreground text-sm tabular">
						{visible.length} of {rows.length} {rows.length === 1 ? 'person' : 'people'}
					</p>
				</>
			)}
		</div>
	);
}

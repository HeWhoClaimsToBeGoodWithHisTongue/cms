import { useQuery, type DehydratedState } from '@tanstack/react-query';
import {
	columnFilteringFeature,
	createColumnHelper,
	createFilteredRowModel,
	createSortedRowModel,
	filterFn_includesString,
	globalFilteringFeature,
	rowSortingFeature,
	sortFn_alphanumeric,
	sortFn_basic,
	tableFeatures,
	useTable,
	type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, House, Link2, MapPinPlus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AppShell } from '@/components/app/AppShell';
import { useQuickActions } from '@/components/app/QuickActions';
import { PeoplePlacesSwitch } from '@/components/places/PeoplePlacesSwitch';
import { MatchRating } from '@/components/rolodex/MatchRating';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { dayLabel, sinceLabel } from '@/lib/client/format';
import { venueSuggestionsQuery, venuesQuery } from '@/lib/client/query';
import { cn } from '@/lib/utils';
import type { VenueSummary } from '@/server/services/venues';

export default function PlacesPage({ state }: { state?: DehydratedState }) {
	return (
		<AppShell active="places" title="Places" titleOnMobile={false} actions={<HomeButton />} state={state}>
			<Places />
		</AppShell>
	);
}

function HomeButton() {
	const quick = useQuickActions();
	return (
		<Button variant="outline" className="bg-card gap-2" onClick={() => quick.openHomeTravel()}>
			<House /> Home &amp; travel
		</Button>
	);
}

type Row = VenueSummary & { last: number; search: string };

const features = tableFeatures({
	rowSortingFeature,
	columnFilteringFeature,
	globalFilteringFeature,
	sortedRowModel: createSortedRowModel(),
	filteredRowModel: createFilteredRowModel(),
	sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic },
	filterFns: { includesString: filterFn_includesString },
});

const helper = createColumnHelper<typeof features, Row>();

const columns = helper.columns([
	helper.accessor('name', { id: 'name', header: 'Place', sortFn: 'alphanumeric' }),
	helper.accessor((r) => r.area ?? '', { id: 'area', header: 'Area', sortFn: 'alphanumeric' }),
	helper.accessor('dateCount', { id: 'dates', header: 'Dates', sortFn: 'basic', sortDescFirst: true }),
	helper.accessor('peopleCount', { id: 'people', header: 'People', sortFn: 'basic', sortDescFirst: true }),
	helper.accessor('last', { id: 'last', header: 'Last date', sortFn: 'basic', sortDescFirst: true }),
	helper.accessor((r) => r.avgRating ?? 0, { id: 'rating', header: 'Average', sortFn: 'basic', sortDescFirst: true }),
	helper.accessor('search', { id: 'search', header: '', enableSorting: false }),
]);

const SORTS: { id: string; label: string; desc: boolean }[] = [
	{ id: 'dates', label: 'Most dates', desc: true },
	{ id: 'last', label: 'Most recent', desc: true },
	{ id: 'rating', label: 'Best rated', desc: true },
	{ id: 'name', label: 'Name', desc: false },
];

const EMPTY: Row[] = [];
const RIGHT = new Set(['dates', 'people', 'last']);

function Places() {
	const quick = useQuickActions();
	const venues = useQuery(venuesQuery());
	const suggestions = useQuery(venueSuggestionsQuery());

	const rows = useMemo<Row[]>(
		() =>
			venues.data?.map((v) => ({
				...v,
				last: v.lastAt ?? 0,
				search: [v.name, v.area, v.address, ...v.aliases, v.notes].filter(Boolean).join(' '),
			})) ?? EMPTY,
		[venues.data],
	);

	const [sorting, setSorting] = useState<SortingState>([{ id: 'dates', desc: true }]);
	const [globalFilter, setGlobalFilter] = useState('');
	const table = useTable({
		features,
		columns,
		data: rows,
		getRowId: (r) => r.id,
		state: { sorting, globalFilter },
		onSortingChange: setSorting,
		onGlobalFilterChange: setGlobalFilter,
		globalFilterFn: 'includesString',
		getColumnCanGlobalFilter: (column) => column.id === 'search',
	});
	const visible = table.getRowModel().rows;
	const now = Date.now();
	const waiting = suggestions.data?.groups.reduce((n, g) => n + g.outings.length, 0) ?? 0;

	return (
		<div className="flex flex-col gap-4">
			<PeoplePlacesSwitch active="places" className="md:hidden" />

			{waiting > 0 && (
				<a href="/places/tidy" className="bg-card hover:bg-muted active:bg-muted flex items-center gap-3 rounded-md border px-4 py-3 transition-colors">
					<Link2 className="text-muted-foreground size-5 shrink-0" />
					<span className="min-w-0 flex-1 text-pretty">
						<span className="block font-semibold">
							<span className="sm:hidden">
								Link {waiting} {waiting === 1 ? 'date' : 'dates'} to places
							</span>
							<span className="max-sm:hidden">
								{waiting} {waiting === 1 ? 'date names a place' : 'dates name places'} you haven't saved
							</span>
						</span>
						<span className="text-muted-foreground block text-sm max-sm:hidden">
							Save each place once and every date there joins up.
						</span>
					</span>
					<ChevronRight className="text-muted-foreground size-5 shrink-0" />
				</a>
			)}

			<div className="flex flex-col gap-3 sm:flex-row sm:items-center">
				<div className="relative flex-1">
					<Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
					<Input
						type="search"
						value={globalFilter}
						onChange={(e) => setGlobalFilter(e.target.value)}
						placeholder="Search places, areas, notes"
						aria-label="Search places"
						className="bg-card pl-9"
					/>
				</div>
				<div className="flex items-center gap-2">
					<Select
						value={sorting[0]?.id ?? 'dates'}
						onValueChange={(id) => setSorting([{ id, desc: SORTS.find((s) => s.id === id)?.desc ?? false }])}
					>
						<SelectTrigger className="bg-card min-w-40 flex-1 md:hidden" aria-label="Sort places">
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
					<Button variant="outline" className="bg-card gap-2 max-sm:w-10 max-sm:px-0" onClick={() => quick.openVenue()} aria-label="New place">
						<MapPinPlus /> <span className="max-sm:sr-only">New place</span>
					</Button>
					<Button
						variant="outline"
						size="icon"
						className="bg-card md:hidden"
						onClick={() => quick.openHomeTravel()}
						aria-label="Home & travel"
						title="Home & travel"
					>
						<House />
					</Button>
				</div>
			</div>

			{venues.isPending ? (
				<Skeleton className="h-80 rounded-md" />
			) : rows.length === 0 ? (
				<div className="border-input flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-5">
					<p className="font-display text-[2rem] leading-none tracking-[0.02em] uppercase">No places yet</p>
					<p className="text-muted-foreground max-w-[44ch] text-pretty">
						Pick a place when you plan a date and it lands here, with everyone you've taken there.
					</p>
					<div className="flex flex-wrap gap-2">
						<Button className="gap-2" onClick={() => quick.openVenue()}>
							<MapPinPlus /> Add a place
						</Button>
						{waiting > 0 && (
							<Button asChild variant="outline" className="bg-card">
								<a href="/places/tidy">Tidy up old dates</a>
							</Button>
						)}
					</div>
				</div>
			) : visible.length === 0 ? (
				<div className="bg-card rounded-md border px-6 py-10 text-center">
					<p className="text-muted-foreground">Nowhere matches “{globalFilter}”.</p>
					<Button variant="outline" className="mt-3" onClick={() => setGlobalFilter('')}>
						Clear search
					</Button>
				</div>
			) : (
				<>
					<ul className="bg-card divide-y rounded-md border md:hidden">
						{visible.map(({ original: v }) => (
							<li key={v.id}>
								<a href={`/places/${v.id}`} className="active:bg-muted flex items-center gap-3 px-4 py-3">
									<span className="min-w-0 flex-1">
										<span className="block truncate font-semibold">{v.name}</span>
										<span className="text-muted-foreground block text-sm text-pretty">
											{[v.area, visitsLine(v)].filter(Boolean).join(SEP)}
										</span>
									</span>
									<span className="text-muted-foreground shrink-0 text-right text-sm font-semibold tabular">
										{v.nextAt ? nextLabel(v.nextAt) : v.lastAt ? sinceLabel(v.lastAt, now) : '—'}
									</span>
								</a>
							</li>
						))}
					</ul>

					<div className="bg-card hidden overflow-hidden rounded-md border md:block">
						<table className="w-full text-sm">
							<thead className="bg-muted/50 border-b">
								<tr>
									{table
										.getHeaderGroups()[0]
										.headers.filter((h) => h.column.id !== 'search')
										.map((header) => {
											const sorted = header.column.getIsSorted();
											return (
												<th
													key={header.id}
													scope="col"
													aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
													className={cn('h-11 px-3 font-semibold first:pl-4 last:pr-4', RIGHT.has(header.column.id) ? 'text-right' : 'text-left')}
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
								{visible.map(({ original: v }) => (
									<tr
										key={v.id}
										className="hover:bg-muted/50 cursor-pointer transition-colors"
										onClick={(e) => {
											if ((e.target as HTMLElement).closest('a')) return;
											window.location.assign(`/places/${v.id}`);
										}}
									>
										<td className="py-2.5 pr-3 pl-4">
											<a href={`/places/${v.id}`} className="block rounded-sm font-semibold">
												{v.name}
											</a>
											{v.aliases.length > 0 && (
												<span className="text-muted-foreground block truncate text-xs">also {v.aliases.join(', ')}</span>
											)}
										</td>
										<td className="text-muted-foreground px-3">{v.area ?? '—'}</td>
										<td className="px-3 text-right font-semibold tabular">{v.dateCount}</td>
										<td className="px-3 text-right tabular">{v.peopleCount}</td>
										<td className="text-muted-foreground px-3 text-right tabular">
											{v.nextAt ? nextLabel(v.nextAt) : v.lastAt ? sinceLabel(v.lastAt, now) : '—'}
										</td>
										<td className="px-3 pr-4">
											{v.avgRating ? (
												<MatchRating value={Math.round(v.avgRating)} matchClassName="h-4 w-1.5" />
											) : (
												<span className="text-muted-foreground">—</span>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<p className="text-muted-foreground text-sm tabular">
						{visible.length} of {rows.length} {rows.length === 1 ? 'place' : 'places'}
					</p>
				</>
			)}
		</div>
	);
}

/** A dot that wraps with the words before it, never starting a line. */
const SEP = '\u00a0· ';

/** "Tonight" and "Tomorrow" already say it's ahead; anything later gets "Next". */
function nextLabel(ms: number) {
	const label = dayLabel(ms);
	return ['Tonight', 'Today', 'Tomorrow'].includes(label) ? label : `Next ${label}`;
}

function visitsLine(v: VenueSummary) {
	if (!v.dateCount) return 'No dates yet';
	const dates = `${v.dateCount}\u00a0${v.dateCount === 1 ? 'date' : 'dates'}`;
	return v.peopleCount > 1 ? `${dates}${SEP}${v.peopleCount}\u00a0people` : dates;
}

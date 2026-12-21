import { useQuery, useQueryClient, type DehydratedState } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { ArrowLeft, CalendarPlus, Combine, ExternalLink, MapPin, MoreHorizontal, Pencil } from 'lucide-react';
import { format } from 'date-fns';
import { useMemo, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app/AppShell';
import { useQuickActions } from '@/components/app/QuickActions';
import { Matchbook } from '@/components/rolodex/Matchbook';
import { MatchRating } from '@/components/rolodex/MatchRating';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { dayLabel, money, shortDate, timeLabel } from '@/lib/client/format';
import { countLabel } from '@/lib/rating';
import { useAppMutation } from '@/lib/client/mutations';
import { pinSourceLabel, travelPhrase } from '@/lib/client/place';
import { keys, venueQuery, venuesQuery } from '@/lib/client/query';
import { distanceLabel, durationLabel, mapsLink } from '@/lib/geo';
import { classifyVenueScale } from '@/lib/rules';
import { coverTone } from '@/lib/tones';
import { nameSimilarity } from '@/lib/venue-identity';
import type { Venue } from '@/server/db/schema';
import type { TravelEstimate } from '@/server/maps';
import type { VenueVisit } from '@/server/services/venues';

export default function PlacePage({ id, state }: { id: string; state?: DehydratedState }) {
	return (
		<AppShell active="places" state={state}>
			<PlaceDetail id={id} />
		</AppShell>
	);
}

function PlaceDetail({ id }: { id: string }) {
	const { data, isPending, isError } = useQuery(venueQuery(id));

	if (isPending) {
		return (
			<div className="flex flex-col gap-4">
				<Skeleton className="h-24 rounded-md" />
				<Skeleton className="h-12 rounded-md" />
				<Skeleton className="h-64 rounded-md" />
			</div>
		);
	}
	if (isError || !data) {
		return (
			<div className="bg-card rounded-md border px-6 py-12 text-center">
				<p className="font-display text-2xl tracking-[0.03em] uppercase">Not in the book</p>
				<p className="text-muted-foreground mt-2">This place may have been deleted or merged.</p>
				<Button asChild variant="outline" className="mt-4">
					<a href="/places">Back to places</a>
				</Button>
			</div>
		);
	}

	const { venue, visits, fromHome } = data;
	return (
		<div className="flex flex-col gap-6">
			<a
				href="/places"
				className="text-muted-foreground hover:text-foreground -mt-1 inline-flex w-fit items-center gap-1.5 text-sm font-medium"
			>
				<ArrowLeft className="size-4" /> Places
			</a>
			<Header venue={venue} />
			<div className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10">
				<div className="order-2 lg:order-none lg:col-start-1 lg:row-start-1">
					<Details venue={venue} visits={visits} fromHome={fromHome} />
				</div>
				<div className="order-3 lg:order-none lg:col-start-1 lg:row-start-2">
					<Company visits={visits} />
				</div>
				{venue.notes && (
					<div className="order-4 lg:order-none lg:col-start-1 lg:row-start-3">
						<section>
							<h2 className="font-display mb-3 text-xl tracking-[0.05em] uppercase">Notes</h2>
							<p className="bg-card rounded-md border p-4 text-[0.95rem] leading-relaxed whitespace-pre-wrap">{venue.notes}</p>
						</section>
					</div>
				)}
				<div className="order-1 lg:order-none lg:col-start-2 lg:row-span-3 lg:row-start-1">
					<Visits venue={venue} visits={visits} />
				</div>
			</div>
		</div>
	);
}

function Header({ venue }: { venue: Venue }) {
	const quick = useQuickActions();
	const [merging, setMerging] = useState(false);
	const where = [venue.area, venue.address].filter(Boolean).join(' · ');

	return (
		<section className="flex flex-col gap-4">
			<div className="min-w-0">
				<h1 className="font-display text-[2.25rem] leading-[0.95] tracking-[0.02em] text-balance uppercase sm:text-[3rem]">
					{venue.name}
				</h1>
				{where && <p className="text-muted-foreground mt-2 text-sm text-pretty">{where}</p>}
				<p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-sm">
					<MapPin className="size-3.5" />
					{pinSourceLabel(venue)}
					{venue.aliases.length > 0 && <span> · also saved as {venue.aliases.join(', ')}</span>}
				</p>
			</div>

			<div className="flex flex-wrap items-center gap-2">
				<Button
					className="bg-mustard text-on-mustard hover:bg-mustard/85 gap-2 font-semibold"
					onClick={() => quick.openOuting({ venueId: venue.id })}
				>
					<CalendarPlus /> Plan a date here
				</Button>
				<Button asChild variant="outline" className="bg-card gap-2 max-sm:w-10 max-sm:px-0">
					<a href={mapsLink(venue)} target="_blank" rel="noreferrer noopener" aria-label="Open in Google Maps" title="Open in Google Maps">
						<ExternalLink /> <span className="max-sm:hidden">Google Maps</span>
					</a>
				</Button>
				<Button
					variant="outline"
					size="icon"
					className="bg-card"
					aria-label="Edit place"
					title="Edit place"
					onClick={() => quick.openVenue({ venue, onDeleted: () => window.location.assign('/places') })}
				>
					<Pencil />
				</Button>
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="outline" size="icon" className="bg-card" aria-label="More actions">
							<MoreHorizontal />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="w-60">
						<DropdownMenuItem className="h-10 gap-3" onSelect={() => setMerging(true)}>
							<Combine /> Merge into another place
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
			<MergeDialog venue={venue} open={merging} onOpenChange={setMerging} />
		</section>
	);
}

function MergeDialog({ venue, open, onOpenChange }: { venue: Venue; open: boolean; onOpenChange: (open: boolean) => void }) {
	const venues = useQuery({ ...venuesQuery(), enabled: open });
	const [target, setTarget] = useState('');
	const others = useMemo(
		() =>
			(venues.data ?? [])
				.filter((v) => v.id !== venue.id)
				.map((v) => ({ v, score: nameSimilarity(venue.name, v.name) }))
				.sort((a, b) => b.score - a.score || a.v.name.localeCompare(b.v.name)),
		[venues.data, venue],
	);
	const client = useQueryClient();
	const merge = useAppMutation(
		async (targetId: string) => {
			const merged = await actions.venues.merge.orThrow({ sourceId: venue.id, targetId });
			// This place no longer exists; don't let the refresh ask for it.
			client.removeQueries({ queryKey: keys.venue(venue.id) });
			return merged;
		},
		{
		scopes: ['venues', 'outings', 'people'],
			success: (merged) => `Merged into ${merged.name}`,
			onSuccess: (merged) => window.location.assign(`/places/${merged.id}`),
		},
	);

	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Merge {venue.name} into…</AlertDialogTitle>
					<AlertDialogDescription>
						Its dates move over and “{venue.name}” is kept as another name for that place. Then this one is gone.
					</AlertDialogDescription>
				</AlertDialogHeader>
				{others.length === 0 ? (
					<p className="text-muted-foreground text-sm">There's no other saved place to merge into yet.</p>
				) : (
					<Select value={target} onValueChange={setTarget}>
						<SelectTrigger className="w-full" aria-label="Place to keep">
							<SelectValue placeholder="Choose the place to keep" />
						</SelectTrigger>
						<SelectContent>
							{others.map(({ v }) => (
								<SelectItem key={v.id} value={v.id}>
									{v.name}
									{v.area ? ` · ${v.area}` : ''}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
				<AlertDialogFooter>
					<AlertDialogCancel>Cancel</AlertDialogCancel>
					<AlertDialogAction
						disabled={!target || merge.isPending}
						onClick={(e) => {
							e.preventDefault();
							merge.mutate(target);
						}}
					>
						{merge.isPending ? 'Merging…' : 'Merge'}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
	return (
		<div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
			<dt className="text-muted-foreground shrink-0 text-sm">{label}</dt>
			<dd className="min-w-0 text-right text-sm font-medium">{children}</dd>
		</div>
	);
}

/** How the rules engine reads the place, and what it went on. */
function ScaleLine({ venue }: { venue: Venue }) {
	const s = classifyVenueScale(venue, Date.now());
	if (s.scale === 'unknown') return <span className="text-muted-foreground font-normal">Not known yet</span>;
	const label = s.scale === 'public' ? 'Busy, public' : 'Small and intimate';
	const basis =
		s.basis === 'you'
			? 'your call'
			: s.basis === 'google_type'
				? `Google: ${s.evidence.matchedType?.replaceAll('_', ' ')}`
				: `from ${countLabel(s.evidence.reviewCount ?? 0)} reviews${s.certainty === 'uncertain' ? ', a guess' : ''}`;
	return (
		<span>
			{label} <span className="text-muted-foreground font-normal">({basis})</span>
		</span>
	);
}

function datesSummary(visits: VenueVisit[]) {
	const now = Date.now();
	const count = (test: (v: VenueVisit) => boolean) => visits.filter(test).length;
	const parts = [
		[count((v) => v.status === 'done'), 'kept'],
		[count((v) => v.status === 'planned' && v.startsAt >= now), 'coming up'],
		[count((v) => v.status === 'planned' && v.startsAt < now), 'to rate'],
		[count((v) => v.status === 'cancelled'), 'called off'],
	] as const;
	return parts.filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`).join(', ') || 'None yet';
}

function Details({ venue, visits, fromHome }: { venue: Venue; visits: VenueVisit[]; fromHome: TravelEstimate | null }) {
	const quick = useQuickActions();
	const kept = visits.filter((v) => v.status === 'done');
	const rated = kept.filter((v) => v.rating != null);
	const avg = rated.length ? rated.reduce((s, v) => s + (v.rating ?? 0), 0) / rated.length : null;
	const spend = kept.reduce((s, v) => s + (v.spend ?? 0), 0);
	const people = new Set(visits.filter((v) => v.status !== 'cancelled').map((v) => v.personId)).size;

	return (
		<section>
			<h2 className="font-display mb-3 text-xl tracking-[0.05em] uppercase">The details</h2>
			<dl className="bg-card divide-y rounded-md border">
				<Fact label="Visits">
					<span className="tabular">{datesSummary(visits)}</span>
				</Fact>
				<Fact label="People">
					<span className="tabular">{people}</span>
				</Fact>
				<Fact label="Average">
					{avg != null ? (
						<span className="inline-flex items-center gap-2">
							<MatchRating value={Math.round(avg)} matchClassName="h-4 w-1.5" />
							<span className="tabular">{avg.toFixed(1)}</span>
						</span>
					) : (
						'—'
					)}
				</Fact>
				<Fact label="Spent here">
					<span className="tabular">{spend > 0 ? money(spend) : '—'}</span>
				</Fact>
				<Fact label="Public rating">
					{venue.publicRating != null || venue.publicReviewCount != null ? (
						<span className="tabular">
							{[
								venue.publicRating != null && venue.publicRating.toFixed(1),
								venue.publicReviewCount != null && `${countLabel(venue.publicReviewCount)} review${venue.publicReviewCount === 1 ? '' : 's'}`,
							]
								.filter(Boolean)
								.join(' · ')}
							{venue.ratingReportedAt != null && (
								<span className="text-muted-foreground block text-xs font-normal">noted {format(venue.ratingReportedAt, 'd MMM yyyy')}</span>
							)}
						</span>
					) : (
						<button
							type="button"
							className="text-muted-foreground hover:text-foreground font-normal underline underline-offset-4"
							onClick={() => quick.openVenue({ venue })}
						>
							Report it
						</button>
					)}
				</Fact>
				<Fact label="What it's like">
					<ScaleLine venue={venue} />
				</Fact>
				<Fact label="From home">
					{fromHome ? (
						<span className="tabular">
							{fromHome.source === 'estimate' ? 'about ' : ''}
							{durationLabel(fromHome.minutes)} {travelPhrase(fromHome.mode)} · {distanceLabel(fromHome.meters)}
						</span>
					) : (
						<button
							type="button"
							className="text-muted-foreground hover:text-foreground font-normal underline underline-offset-4"
							onClick={() => (venue.lat == null ? quick.openVenue({ venue }) : quick.openHomeTravel())}
						>
							{venue.lat == null ? 'Pin this place first' : 'Set your home'}
						</button>
					)}
				</Fact>
			</dl>
		</section>
	);
}

function Company({ visits }: { visits: VenueVisit[] }) {
	const people = useMemo(() => {
		const map = new Map<string, { id: string; name: string; photoKey: string | null; stage: VenueVisit['personStage']; count: number; last: number }>();
		for (const v of visits) {
			if (v.status === 'cancelled') continue;
			const entry = map.get(v.personId) ?? { id: v.personId, name: v.personName, photoKey: v.personPhotoKey, stage: v.personStage, count: 0, last: 0 };
			entry.count++;
			entry.last = Math.max(entry.last, v.startsAt);
			map.set(v.personId, entry);
		}
		return [...map.values()].sort((a, b) => b.last - a.last);
	}, [visits]);

	return (
		<section>
			<h2 className="font-display mb-3 text-xl tracking-[0.05em] uppercase">Who you've brought</h2>
			{people.length === 0 ? (
				<p className="text-muted-foreground text-sm">Nobody yet. First time's on you.</p>
			) : (
				<ul className="bg-card divide-y rounded-md border">
					{people.map((p) => (
						<li key={p.id}>
							<a href={`/people/${p.id}`} className="hover:bg-muted/60 active:bg-muted flex items-center gap-3 px-4 py-2.5 transition-colors">
								<PersonAvatar name={p.name} photoKey={p.photoKey} stage={p.stage} size="sm" />
								<span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
								<span className="text-muted-foreground text-sm tabular">
									{p.count > 1 ? `${p.count} dates · ` : ''}
									{shortDate(p.last)}
								</span>
							</a>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

function Visits({ venue, visits }: { venue: Venue; visits: VenueVisit[] }) {
	const quick = useQuickActions();
	const now = Date.now();
	const upcoming = visits.filter((o) => o.status === 'planned' && o.startsAt >= now).sort((a, b) => a.startsAt - b.startsAt);
	const past = visits.filter((o) => !(o.status === 'planned' && o.startsAt >= now));

	return (
		<section className="flex flex-col gap-4">
			<h2 className="font-display text-xl tracking-[0.05em] uppercase">Dates here</h2>
			{visits.length === 0 ? (
				<div className="border-input flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-5">
					<p className="font-display text-2xl leading-none tracking-[0.02em] uppercase">Not been yet</p>
					<p className="text-muted-foreground text-pretty">Saved for a rainy day. Or a sunny one.</p>
					<Button className="gap-2" onClick={() => quick.openOuting({ venueId: venue.id })}>
						<CalendarPlus /> Plan a date here
					</Button>
				</div>
			) : (
				<>
					{upcoming.map((o) => (
						<Matchbook
							key={o.id}
							tone={coverTone(o.id)}
							title={o.title}
							size="md"
							onClick={() => quick.openOuting({ outing: o })}
							label={`${o.title} with ${o.personName}, ${dayLabel(o.startsAt)} at ${timeLabel(o.startsAt)}. Edit.`}
						>
							<span className="block text-[0.95rem] font-medium">
								with <span className="font-bold">{o.personName}</span>
							</span>
							<span className="font-display text-ink-2 mt-auto block pt-2 text-xl leading-none tracking-[0.03em] uppercase">
								{dayLabel(o.startsAt)} {timeLabel(o.startsAt).replace(' ', '')}
							</span>
						</Matchbook>
					))}
					{past.length > 0 && (
						<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
							{past.map((o) => (
								<Matchbook
									key={o.id}
									tone={coverTone(o.id)}
									title={o.title}
									size="sm"
									dimmed={o.status === 'cancelled'}
									onClick={() => quick.openOuting({ outing: o })}
									label={`${o.title} with ${o.personName}, ${shortDate(o.startsAt)}. ${o.status === 'cancelled' ? 'Cancelled' : `Rated ${o.rating ?? 'no'} of 5`}. Edit.`}
									className="min-h-36"
									footer={
										o.status === 'cancelled' ? (
											<span className="text-muted-foreground text-xs font-medium">Cancelled</span>
										) : o.status === 'planned' ? (
											<span className="text-xs font-semibold">Rate it</span>
										) : (
											<MatchRating value={o.rating} />
										)
									}
								>
									<span className="mt-auto block text-xs font-semibold opacity-90">
										{o.personName} · {shortDate(o.startsAt)}
									</span>
								</Matchbook>
							))}
						</div>
					)}
				</>
			)}
		</section>
	);
}

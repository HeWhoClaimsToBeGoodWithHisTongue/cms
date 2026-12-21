import { useQuery, useQueryClient, type DehydratedState } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { ArrowLeft, Check, Link2, MapPinPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app/AppShell';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { shortDate } from '@/lib/client/format';
import { errorMessage } from '@/lib/client/mutations';
import { keys, venueSuggestionsQuery, venuesQuery } from '@/lib/client/query';
import { findDuplicates } from '@/lib/venue-identity';
import type { VenueSuggestion } from '@/server/services/venues';

export default function TidyPlacesPage({ state }: { state?: DehydratedState }) {
	return (
		<AppShell active="places" state={state}>
			<Tidy />
		</AppShell>
	);
}

function Tidy() {
	const suggestions = useQuery(venueSuggestionsQuery());
	const [skipped, setSkipped] = useState<Set<string>>(new Set());
	const groups = (suggestions.data?.groups ?? []).filter((g) => !skipped.has(g.key));

	return (
		<div className="flex max-w-3xl flex-col gap-5">
			<a
				href="/places"
				className="text-muted-foreground hover:text-foreground -mt-1 inline-flex w-fit items-center gap-1.5 text-sm font-medium"
			>
				<ArrowLeft className="size-4" /> Places
			</a>
			<h1 className="font-display -mb-2 text-[2rem] leading-none tracking-[0.02em] uppercase md:text-[2.5rem]">Tidy up places</h1>
			<p className="text-muted-foreground max-w-[60ch] text-pretty">
				These dates name a place in their title or location, but it isn't a saved place yet. Save each one once and
				every date there joins up. Nothing changes until you say so.
			</p>

			{suggestions.isPending ? (
				<div className="flex flex-col gap-3">
					<Skeleton className="h-44 rounded-md" />
					<Skeleton className="h-44 rounded-md" />
				</div>
			) : groups.length === 0 ? (
				<div className="border-input flex flex-col items-start gap-3 rounded-md border-2 border-dashed p-5">
					<p className="font-display text-[2rem] leading-none tracking-[0.02em] uppercase">All tidy</p>
					<p className="text-muted-foreground text-pretty">
						{skipped.size > 0 ? 'The rest are skipped for now.' : 'Every date that names a place is linked to one.'}
					</p>
					<Button asChild variant="outline" className="bg-card">
						<a href="/places">Back to places</a>
					</Button>
				</div>
			) : (
				<ul className="flex flex-col gap-3">
					{groups.map((g) => (
						<li key={g.key}>
							<SuggestionCard group={g} onSkip={() => setSkipped((s) => new Set(s).add(g.key))} />
						</li>
					))}
				</ul>
			)}

			{(suggestions.data?.unplaced ?? 0) > 0 && (
				<p className="text-muted-foreground text-sm text-pretty">
					{suggestions.data!.unplaced} {suggestions.data!.unplaced === 1 ? 'date doesn’t' : 'dates don’t'} mention a place at all.
					Open one from the calendar and pick its place there.
				</p>
			)}
		</div>
	);
}

function SuggestionCard({ group, onSkip }: { group: VenueSuggestion; onSkip: () => void }) {
	const client = useQueryClient();
	const venues = useQuery(venuesQuery());
	const [name, setName] = useState(group.name);
	const [area, setArea] = useState(group.area ?? '');
	const [chosen, setChosen] = useState<Set<string>>(() => new Set(group.outings.map((o) => o.id)));
	const [busy, setBusy] = useState(false);

	// Re-checked as the name is edited, so renaming to a saved place offers to link to it.
	const match = useMemo(() => {
		if (!name.trim()) return null;
		const best = findDuplicates({ name: name.trim() }, venues.data ?? [])[0];
		return best ? { venue: best.venue, reason: best.reason } : group.match;
	}, [name, venues.data, group.match]);

	const ids = [...chosen];
	const done = (message: string) => {
		toast.success(message);
		for (const k of [keys.venues, keys.outings, keys.people]) client.invalidateQueries({ queryKey: k });
	};

	const run = async (work: () => Promise<void>) => {
		setBusy(true);
		try {
			await work();
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setBusy(false);
		}
	};

	const linkTo = (venueId: string, venueName: string) =>
		run(async () => {
			const { linked } = await actions.venues.link.orThrow({ venueId, outingIds: ids });
			done(`${linked} ${linked === 1 ? 'date' : 'dates'} now at ${venueName}`);
		});

	const saveNew = () =>
		run(async () => {
			const venue = await actions.venues.create.orThrow({ name: name.trim(), area: area.trim() || null });
			const { linked } = await actions.venues.link.orThrow({ venueId: venue.id, outingIds: ids });
			done(`Saved ${venue.name} and linked ${linked} ${linked === 1 ? 'date' : 'dates'}`);
		});

	const toggle = (id: string) =>
		setChosen((s) => {
			const next = new Set(s);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	return (
		<section className="bg-card flex flex-col gap-4 rounded-md border p-4" aria-label={`Suggested place: ${group.name}`}>
			<div className={match ? 'grid gap-3' : 'grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]'}>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor={`name-${group.key}`}>Place</Label>
					<Input id={`name-${group.key}`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
				</div>
				{/* Linking keeps the saved place's own area, so the field only shows for a new place. */}
				{!match && (
					<div className="flex flex-col gap-1.5">
						<Label htmlFor={`area-${group.key}`}>Area</Label>
						<Input
							id={`area-${group.key}`}
							value={area}
							onChange={(e) => setArea(e.target.value)}
							placeholder="Optional"
							autoComplete="off"
						/>
					</div>
				)}
			</div>

			<fieldset className="flex flex-col">
				<legend className="text-muted-foreground mb-1 text-sm">
					{group.outings.length === 1 ? 'The date' : `${group.outings.length} dates`}
				</legend>
				{group.outings.map((o) => (
					<label key={o.id} className="hover:bg-muted/60 -mx-2 flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5">
						<Checkbox checked={chosen.has(o.id)} onCheckedChange={() => toggle(o.id)} />
						<span className="min-w-0 flex-1 text-sm">
							<span className="font-medium">{o.title}</span>
							<span className="text-muted-foreground"> · {o.personName}</span>
						</span>
						<span className="text-muted-foreground shrink-0 text-sm tabular">{shortDate(o.startsAt)}</span>
					</label>
				))}
			</fieldset>

			<div className="flex flex-wrap items-center gap-2">
				{match ? (
					<>
						<Button disabled={busy || ids.length === 0 || !name.trim()} onClick={() => linkTo(match.venue.id, match.venue.name)} className="gap-2">
							<Link2 /> Link to {match.venue.name}
						</Button>
						<Button variant="outline" disabled={busy || ids.length === 0 || !name.trim()} onClick={saveNew} className="gap-2">
							<MapPinPlus /> Save as a new place
						</Button>
					</>
				) : (
					<Button disabled={busy || ids.length === 0 || !name.trim()} onClick={saveNew} className="gap-2">
						<Check /> Save place
					</Button>
				)}
				<Button variant="ghost" disabled={busy} onClick={onSkip}>
					Skip
				</Button>
				{match && <span className="text-muted-foreground text-sm">{match.reason}</span>}
			</div>
		</section>
	);
}

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { ChevronsUpDown, Loader2, MapPin, PenLine, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { errorMessage } from '@/lib/client/mutations';
import { keys, settingsQuery, venuesQuery } from '@/lib/client/query';
import { pinOf } from '@/lib/geo';
import type { VenueInput } from '@/lib/schemas';
import { cn } from '@/lib/utils';
import { normalizeVenueName, type VenueMatch } from '@/lib/venue-identity';
import type { Venue } from '@/server/db/schema';
import { DuplicateChoice } from './DuplicateChoice';
import { usePlaceSearch, type PlaceSuggestion } from './usePlaceSearch';

export type PlaceValue = { venueId: string | null; location: string };

type Pending = { candidate: VenueInput; duplicates: (VenueMatch & { venue: Venue })[] };

const lastUsed = (v: { lastAt: number | null; nextAt: number | null; updatedAt: number }) =>
	Math.max(v.lastAt ?? 0, v.nextAt ?? 0, v.updatedAt);

/**
 * Where a date happens: a saved place, a Google Maps place (saved on pick), or
 * plain text for somewhere you'd rather not save. New places are checked for
 * duplicates before they're saved.
 */
export function VenuePicker({
	id,
	value,
	onChange,
}: {
	id: string;
	value: PlaceValue;
	onChange: (next: PlaceValue, venue?: Venue) => void;
}) {
	const client = useQueryClient();
	const venues = useQuery(venuesQuery());
	const settings = useQuery(settingsQuery());
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const [pending, setPending] = useState<Pending | null>(null);
	const [busy, setBusy] = useState(false);

	const mapsOn = settings.data?.mapsEnabled ?? false;
	const google = usePlaceSearch(query, open && mapsOn && !pending, pinOf(settings.data?.home));
	const selected = venues.data?.find((v) => v.id === value.venueId);
	const q = query.trim();

	const saved = useMemo(() => {
		const all = venues.data ?? [];
		if (!q) return [...all].sort((a, b) => lastUsed(b) - lastUsed(a)).slice(0, 8);
		const key = normalizeVenueName(q);
		return all
			.filter((v) =>
				[v.name, v.area ?? '', ...v.aliases].some((n) => normalizeVenueName(n).includes(key) || n.toLowerCase().includes(q.toLowerCase())),
			)
			.sort((a, b) => Number(normalizeVenueName(b.name).startsWith(key)) - Number(normalizeVenueName(a.name).startsWith(key)) || b.dateCount - a.dateCount)
			.slice(0, 8);
	}, [venues.data, q]);

	// A Google result that is already saved shows as the saved place instead.
	const savedPlaceIds = new Set((venues.data ?? []).map((v) => v.providerPlaceId).filter(Boolean));
	const suggestions = google.suggestions.filter((s) => !savedPlaceIds.has(s.placeId));
	const exactSaved = saved.some((v) => normalizeVenueName(v.name) === normalizeVenueName(q));

	const close = () => {
		setOpen(false);
		setQuery('');
		setPending(null);
	};

	const choose = (venue: Venue) => {
		onChange({ venueId: venue.id, location: value.location }, venue);
		close();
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

	const create = (candidate: VenueInput) =>
		run(async () => {
			const venue = await actions.venues.create.orThrow(candidate);
			client.invalidateQueries({ queryKey: keys.venues });
			toast.success(`Saved ${venue.name}`);
			choose(venue);
		});

	const pickGoogle = (s: PlaceSuggestion) =>
		run(async () => {
			const { candidate, existing, duplicates } = await google.resolve(s);
			if (existing) return choose(existing);
			if (duplicates.length) return setPending({ candidate, duplicates });
			await create(candidate);
		});

	const addNew = (name: string) =>
		run(async () => {
			const duplicates = await actions.venues.duplicates.orThrow({ name });
			if (duplicates.length) return setPending({ candidate: { name }, duplicates });
			await create({ name });
		});

	/** Keeps the saved place; a Google pick also gives it the pin and place ID it was missing. */
	const keepSaved = (venue: Venue) =>
		run(async () => {
			const c = pending?.candidate;
			if (c?.provider === 'google' && !venue.providerPlaceId) {
				const linked = await actions.venues.update.orThrow({
					id: venue.id,
					lat: c.lat,
					lng: c.lng,
					provider: 'google',
					providerPlaceId: c.providerPlaceId,
					placeSignals: c.placeSignals,
					timeZone: venue.timeZone ?? c.timeZone,
					address: venue.address ?? c.address,
					area: venue.area ?? c.area,
				});
				client.invalidateQueries({ queryKey: keys.venues });
				return choose(linked);
			}
			choose(venue);
		});

	return (
		<Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())} modal>
			<PopoverTrigger asChild>
				<Button
					id={id}
					type="button"
					variant="outline"
					role="combobox"
					aria-expanded={open}
					className="border-input dark:bg-input/30 hover:bg-muted/40 h-10 w-full justify-between gap-2 bg-transparent px-2.5 text-base font-normal md:h-9 md:text-sm"
				>
					<span className="flex min-w-0 items-center gap-2">
						<MapPin className="text-muted-foreground" />
						{selected ? (
							<span className="min-w-0 truncate">
								<span className="font-medium">{selected.name}</span>
								{selected.area && <span className="text-muted-foreground"> · {selected.area}</span>}
							</span>
						) : value.location ? (
							<span className="min-w-0 truncate">
								{value.location}
								<span className="text-muted-foreground"> · not saved</span>
							</span>
						) : (
							<span className="text-muted-foreground">Pick or add a place</span>
						)}
					</span>
					<ChevronsUpDown className="text-muted-foreground" />
				</Button>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0">
				{pending ? (
					<DuplicateChoice
						name={pending.candidate.name}
						duplicates={pending.duplicates}
						busy={busy}
						onUseSaved={keepSaved}
						onSaveNew={() => create(pending.candidate)}
						onBack={() => setPending(null)}
					/>
				) : (
					<Command shouldFilter={false} loop>
						<CommandInput
							value={query}
							onValueChange={setQuery}
							placeholder={mapsOn ? 'Search saved places and Google Maps' : 'Search saved places'}
						/>
						<CommandList className="max-h-[min(22rem,50dvh)]">
							{saved.length > 0 && (
								<CommandGroup heading={q ? 'Saved places' : 'Recent places'}>
									{saved.map((v) => (
										<CommandItem key={v.id} value={`saved:${v.id}`} onSelect={() => choose(v)} disabled={busy}>
											<span className="min-w-0 flex-1">
												<span className={cn('block truncate font-medium', v.id === value.venueId && 'underline underline-offset-4')}>
													{v.name}
												</span>
												<span className="text-muted-foreground block truncate text-xs">
													{[v.area, v.dateCount ? `${v.dateCount} ${v.dateCount === 1 ? 'date' : 'dates'}` : null].filter(Boolean).join(' · ') ||
														'Saved'}
												</span>
											</span>
										</CommandItem>
									))}
								</CommandGroup>
							)}

							{mapsOn && q.length >= 2 && (
								<CommandGroup heading="Google Maps">
									{suggestions.map((s) => (
										<CommandItem key={s.placeId} value={`google:${s.placeId}`} onSelect={() => pickGoogle(s)} disabled={busy}>
											<span className="min-w-0 flex-1">
												<span className="block truncate font-medium">{s.name}</span>
												{s.secondary && <span className="text-muted-foreground block truncate text-xs">{s.secondary}</span>}
											</span>
										</CommandItem>
									))}
									{google.searching && suggestions.length === 0 && (
										<div className="text-muted-foreground flex min-h-10 items-center gap-2 px-2 text-sm">
											<Loader2 className="size-4 animate-spin" /> Looking on Google Maps
										</div>
									)}
									{!google.searching && suggestions.length === 0 && (
										<div className="text-muted-foreground flex min-h-10 items-center px-2 text-sm">
											{google.error ? errorMessage(google.error) : 'Nothing on Google Maps by that name'}
										</div>
									)}
								</CommandGroup>
							)}

							{q && (
								<CommandGroup heading="Or">
									{!exactSaved && (
										<CommandItem value="new" onSelect={() => addNew(q)} disabled={busy}>
											<Plus /> Save “{q}” as a new place
										</CommandItem>
									)}
									<CommandItem value="text" onSelect={() => (onChange({ venueId: null, location: q }), close())} disabled={busy}>
										<PenLine /> Just write “{q}”
									</CommandItem>
								</CommandGroup>
							)}

							{!q && (value.venueId || value.location) && (
								<CommandGroup>
									<CommandItem value="clear" onSelect={() => (onChange({ venueId: null, location: '' }), close())}>
										<X /> No place
									</CommandItem>
								</CommandGroup>
							)}

							{!q && saved.length === 0 && (
								<p className="text-muted-foreground px-3 py-4 text-sm text-pretty">
									No saved places yet. Type a name to {mapsOn ? 'find it on Google Maps or ' : ''}save it.
								</p>
							)}
						</CommandList>
						{!mapsOn && q.length >= 2 && (
							<p className="text-muted-foreground border-t px-3 py-2 text-xs text-pretty">
								Google Maps isn't connected, so this searches saved places only.
							</p>
						)}
						{busy && (
							<div className="text-muted-foreground flex items-center gap-2 border-t px-3 py-2 text-xs">
								<Loader2 className="size-3.5 animate-spin" /> Saving
							</div>
						)}
					</Command>
				)}
			</PopoverContent>
		</Popover>
	);
}

import { useQuery } from '@tanstack/react-query';
import { Crosshair, ExternalLink, Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/client/mutations';
import { currentPosition, parseCoordinates, pinSourceLabel } from '@/lib/client/place';
import { settingsQuery } from '@/lib/client/query';
import type { VenueProvider } from '@/lib/domain';
import { mapsLink, pinOf, type LatLng } from '@/lib/geo';
import { usePlaceSearch, type PlaceSuggestion } from './usePlaceSearch';

export type Pin = {
	lat: number | null;
	lng: number | null;
	provider: VenueProvider | null;
	providerPlaceId: string | null;
};

/** What a Google pick knows beyond the pin, offered to fill empty fields. */
export type PinExtras = { name?: string; address?: string | null; area?: string | null };

type Mode = 'idle' | 'google' | 'coords';

/**
 * Sets a place's pin three ways: from Google Maps, from where you're standing,
 * or by pasting coordinates. A pin is what travel times are measured from.
 */
export function PinField({
	id,
	value,
	onChange,
	name,
}: {
	id: string;
	value: Pin;
	onChange: (pin: Pin, extras?: PinExtras) => void;
	/** Seeds the Google search with the place's name. */
	name?: string;
}) {
	const { data: settings } = useQuery(settingsQuery());
	const mapsOn = settings?.mapsEnabled ?? false;
	const [mode, setMode] = useState<Mode>('idle');
	const [locating, setLocating] = useState(false);
	const pin = pinOf(value);

	const here = async () => {
		setLocating(true);
		try {
			const p = await currentPosition();
			onChange({ ...p, provider: 'device', providerPlaceId: null });
			setMode('idle');
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setLocating(false);
		}
	};

	return (
		<div className="flex flex-col gap-3 rounded-md border p-3">
			<div className="flex items-start gap-2.5">
				<MapPin className={pin ? 'text-foreground mt-0.5 size-4' : 'text-muted-foreground mt-0.5 size-4'} />
				<div className="min-w-0 flex-1">
					<p className="text-sm font-medium">{pinSourceLabel({ lat: value.lat, provider: value.provider })}</p>
					<p className="text-muted-foreground text-xs text-pretty tabular">
						{pin
							? `${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}`
							: 'Add a pin so travel times can be worked out.'}
					</p>
				</div>
				{pin && (
					<a
						href={mapsLink({ name: name ?? '', ...value })}
						target="_blank"
						rel="noreferrer noopener"
						className="text-muted-foreground hover:text-foreground inline-flex min-h-10 items-center gap-1 text-sm font-medium md:min-h-9"
					>
						Map <ExternalLink className="size-3.5" />
					</a>
				)}
			</div>

			<div className="flex flex-wrap gap-2">
				{mapsOn && (
					<Button type="button" variant="outline" aria-pressed={mode === 'google'} onClick={() => setMode(mode === 'google' ? 'idle' : 'google')}>
						<Search /> Google Maps
					</Button>
				)}
				<Button type="button" variant="outline" onClick={here} disabled={locating}>
					{locating ? <Loader2 className="animate-spin" /> : <LocateFixed />} Where I am
				</Button>
				<Button type="button" variant="outline" aria-pressed={mode === 'coords'} onClick={() => setMode(mode === 'coords' ? 'idle' : 'coords')}>
					<Crosshair /> Coordinates
				</Button>
				{pin && (
					<Button
						type="button"
						variant="ghost"
						onClick={() => onChange({ lat: null, lng: null, provider: null, providerPlaceId: null })}
					>
						<X /> Remove
					</Button>
				)}
			</div>

			{mode === 'google' && (
				<GoogleSearch
					id={`${id}-google`}
					initial={name ?? ''}
					near={pinOf(settings?.home)}
					onPick={(p, extras) => {
						onChange(p, extras);
						setMode('idle');
					}}
				/>
			)}
			{mode === 'coords' && (
				<CoordinatesInput
					id={`${id}-coords`}
					onPick={(p) => {
						onChange({ ...p, provider: 'manual', providerPlaceId: null });
						setMode('idle');
					}}
				/>
			)}
		</div>
	);
}

function GoogleSearch({
	id,
	initial,
	near,
	onPick,
}: {
	id: string;
	initial: string;
	near: LatLng | null;
	onPick: (pin: Pin, extras: PinExtras) => void;
}) {
	const [query, setQuery] = useState(initial);
	const [busy, setBusy] = useState<string | null>(null);
	const search = usePlaceSearch(query, true, near);

	const pick = async (s: PlaceSuggestion) => {
		setBusy(s.placeId);
		try {
			const { candidate } = await search.resolve(s);
			onPick(
				{ lat: candidate.lat, lng: candidate.lng, provider: 'google', providerPlaceId: candidate.providerPlaceId },
				{ name: candidate.name, address: candidate.address, area: candidate.area },
			);
		} catch (err) {
			toast.error(errorMessage(err));
		} finally {
			setBusy(null);
		}
	};

	return (
		<div className="flex flex-col gap-2">
			<label htmlFor={id} className="sr-only">
				Search Google Maps
			</label>
			<Input id={id} type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Google Maps" />
			{search.suggestions.length > 0 ? (
				<ul className="divide-y rounded-md border">
					{search.suggestions.slice(0, 5).map((s) => (
						<li key={s.placeId}>
							<button
								type="button"
								disabled={busy != null}
								onClick={() => pick(s)}
								className="hover:bg-muted focus-visible:bg-muted flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left outline-none disabled:opacity-60"
							>
								<span className="min-w-0 flex-1">
									<span className="block truncate text-sm font-medium">{s.name}</span>
									{s.secondary && <span className="text-muted-foreground block truncate text-xs">{s.secondary}</span>}
								</span>
								{busy === s.placeId && <Loader2 className="size-4 animate-spin" />}
							</button>
						</li>
					))}
				</ul>
			) : (
				query.trim().length >= 2 && (
					<p className="text-muted-foreground text-sm">
						{search.searching ? 'Looking…' : search.error ? errorMessage(search.error) : 'Nothing on Google Maps by that name.'}
					</p>
				)
			)}
		</div>
	);
}

function CoordinatesInput({ id, onPick }: { id: string; onPick: (pin: { lat: number; lng: number }) => void }) {
	const [text, setText] = useState('');
	const parsed = parseCoordinates(text);
	return (
		<div className="flex flex-col gap-1.5">
			<label htmlFor={id} className="text-sm font-medium">
				Latitude, longitude
			</label>
			<div className="flex gap-2">
				<Input
					id={id}
					inputMode="decimal"
					autoFocus
					value={text}
					onChange={(e) => setText(e.target.value)}
					placeholder="51.50722, -0.12750"
					aria-invalid={text.length > 0 && !parsed}
					className="tabular"
				/>
				<Button type="button" variant="outline" disabled={!parsed} onClick={() => parsed && onPick(parsed)}>
					Use
				</Button>
			</div>
			<p className="text-muted-foreground text-xs">Copy them from any maps app: long-press the spot and share.</p>
		</div>
	);
}

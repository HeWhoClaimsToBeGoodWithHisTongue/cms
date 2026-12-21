import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { VenueMatch } from '@/lib/venue-identity';
import type { Venue } from '@/server/db/schema';

/** "Is this a place you already saved?" Shown before a new place is created. */
export function DuplicateChoice({
	name,
	duplicates,
	busy,
	onUseSaved,
	onSaveNew,
	onBack,
}: {
	name: string;
	duplicates: (VenueMatch & { venue: Venue })[];
	busy: boolean;
	onUseSaved: (venue: Venue) => void;
	onSaveNew: () => void;
	onBack?: () => void;
}) {
	const sure = duplicates[0]?.level === 'likely';
	return (
		<div className="flex flex-col gap-3 p-3" role="group" aria-labelledby="dup-title">
			<div>
				<p id="dup-title" className="font-semibold">
					{sure ? 'Already in the book?' : 'Same place?'}
				</p>
				<p className="text-muted-foreground text-sm text-pretty">
					“{name}” looks like {duplicates.length === 1 ? 'a place' : 'places'} you saved before.
				</p>
			</div>
			<ul className="flex flex-col gap-2">
				{duplicates.slice(0, 3).map((d) => (
					<li key={d.venue.id}>
						<button
							type="button"
							disabled={busy}
							onClick={() => onUseSaved(d.venue)}
							className="hover:bg-muted focus-visible:ring-ring/50 flex min-h-12 w-full flex-col items-start rounded-md border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-3 disabled:opacity-60"
						>
							<span className="font-medium">Use {d.venue.name}</span>
							<span className="text-muted-foreground text-xs">
								{[d.venue.area, d.reason].filter(Boolean).join(' · ')}
							</span>
						</button>
					</li>
				))}
			</ul>
			<div className="flex items-center gap-2">
				{onBack && (
					<Button type="button" variant="ghost" size="icon" onClick={onBack} aria-label="Back to search" disabled={busy}>
						<ArrowLeft />
					</Button>
				)}
				<Button type="button" variant="outline" className="flex-1" onClick={onSaveNew} disabled={busy}>
					{busy && <Loader2 className="animate-spin" />}
					No, save it as a new place
				</Button>
			</div>
		</div>
	);
}

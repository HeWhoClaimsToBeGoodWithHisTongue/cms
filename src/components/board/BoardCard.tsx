import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EllipsisVertical } from 'lucide-react';
import { Fragment } from 'react';
import { MatchRating } from '@/components/rolodex/MatchRating';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import { StageTag } from '@/components/rolodex/StageTag';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { WhoWentQuiet } from '@/components/app/WhoWentQuiet';
import { ghostedByMeta, sourceLabel, stageChoiceValue, type GhostedBy, type Stage } from '@/lib/domain';
import { sinceLabel, sinceSentence } from '@/lib/client/format';
import { TONE_SWATCH } from '@/lib/tones';
import { cn } from '@/lib/utils';
import type { Person } from '@/server/db/schema';
import { EXIT_CHOICES, FORWARD_CHOICES, isOverdue } from './model';

/** Avatar, name, where you met, time since you last talked, and the spark. */
function CardFace({ person, now }: { person: Person; now: number }) {
	const overdue = isOverdue(person, now);
	const who = person.stage === 'ghosted' ? ghostedByMeta(person.ghostedBy) : null;
	return (
		<>
			<PersonAvatar name={person.name} photoKey={person.photoKey} stage={person.stage} />
			<span className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="flex items-baseline justify-between gap-2">
					<span className="truncate font-semibold">{person.name}</span>
					<span
						className={cn(
							'shrink-0 text-sm leading-none font-semibold tabular',
							overdue ? 'text-destructive' : 'text-muted-foreground',
						)}
						title={overdue ? `Overdue: you wanted to talk every ${person.nudgeEveryDays} days` : 'Since you last talked'}
					>
						{sinceLabel(person.lastContactedAt ?? person.createdAt, now)}
					</span>
				</span>
				<span className="flex items-center justify-between gap-2">
					<span className="text-muted-foreground truncate text-sm">{sourceLabel(person.source)}</span>
					{person.vibe ? (
						<MatchRating value={person.vibe} label="Spark" className="shrink-0" matchClassName="h-3.5 w-[5px]" />
					) : null}
				</span>
				{/* Exit columns are narrow: who went quiet gets a line of its own so it never truncates. */}
				{who && <StageTag stage="ghosted" ghostedBy={who.id} className="mt-1 h-5 self-start px-1.5 text-[10px]" />}
			</span>
		</>
	);
}

function cardLabel(person: Person, now: number) {
	const parts = [person.name];
	if (person.stage === 'ghosted') parts.push(ghostedByMeta(person.ghostedBy)?.label.toLowerCase() ?? 'not said who went quiet');
	parts.push(
		sourceLabel(person.source),
		sinceSentence(person.lastContactedAt ?? person.createdAt, now).toLowerCase(),
	);
	if (isOverdue(person, now)) parts.push('overdue for a message');
	if (person.vibe) parts.push(`spark ${person.vibe} of 5`);
	return parts.join(', ');
}

export function SortableCard({
	person,
	now,
	onMove,
}: {
	person: Person;
	now: number;
	onMove: (person: Person, stage: Stage, ghostedBy: GhostedBy | null) => void;
}) {
	const { setNodeRef, setActivatorNodeRef, listeners, attributes, transform, transition, isDragging } = useSortable({
		id: person.id,
	});
	const unsaid = person.stage === 'ghosted' && !person.ghostedBy;

	return (
		<li
			ref={setNodeRef}
			style={{ transform: CSS.Translate.toString(transform), transition }}
			className={cn(
				'bg-card relative flex flex-col rounded-md border transition-[border-color,box-shadow]',
				'has-[a:focus-visible]:ring-ring has-[a:focus-visible]:ring-2',
				isDragging
					? 'border-input border-2 border-dashed bg-transparent *:invisible'
					: 'hover:border-input hover:shadow-[0_6px_14px_-10px_rgb(74_26_29/0.45)]',
			)}
		>
			<div className="flex items-center">
				<a
					ref={setActivatorNodeRef}
					href={`/people/${person.id}`}
					{...listeners}
					aria-describedby={attributes['aria-describedby']}
					aria-label={cardLabel(person, now)}
					draggable={false}
					className="flex min-h-16 min-w-0 flex-1 touch-manipulation items-center gap-3 rounded-md py-3 pr-1 pl-3 outline-none select-none [-webkit-touch-callout:none] md:cursor-grab"
				>
					<CardFace person={person} now={now} />
				</a>
				<MoveMenu person={person} onMove={(stage, ghostedBy) => onMove(person, stage, ghostedBy)} />
			</div>
			{unsaid && <WhoWentQuiet person={person} className="border-t border-dashed px-3 pt-2.5 pb-3" />}
		</li>
	);
}

/** The card as it rides under a finger or pointer. */
export function CardOverlay({ person, now }: { person: Person; now: number }) {
	// dnd-kit measures the overlay's only child for collisions, so the tilt lives one level down
	// where it can't inflate the hit box.
	return (
		<div className="cursor-grabbing">
			<div className="bg-card ring-input flex items-center rounded-md border shadow-[0_22px_36px_-16px_rgb(74_26_29/0.55)] ring-1 motion-safe:-rotate-2">
				<div className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-3 pr-1 pl-3">
					<CardFace person={person} now={now} />
				</div>
				<span className="text-muted-foreground mr-1.5 grid size-10 shrink-0 place-items-center md:size-9" aria-hidden>
					<EllipsisVertical className="size-4" />
				</span>
			</div>
		</div>
	);
}

/** The reliable path on phones and keyboards: pick a column, land at the end of it. */
function MoveMenu({ person, onMove }: { person: Person; onMove: (stage: Stage, ghostedBy: GhostedBy | null) => void }) {
	const here = stageChoiceValue(person.stage, person.ghostedBy);
	const groups = [FORWARD_CHOICES, EXIT_CHOICES].map((group) => group.filter((c) => c.value !== here));
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					aria-label={`Move ${person.name}`}
					className="text-muted-foreground hover:text-foreground mr-1.5"
				>
					<EllipsisVertical />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				<DropdownMenuLabel className="text-muted-foreground">Move to</DropdownMenuLabel>
				{groups.map((group, i) => (
					<Fragment key={i}>
						{i > 0 && <DropdownMenuSeparator />}
						<DropdownMenuGroup>
							{group.map((c) => (
								<DropdownMenuItem key={c.value} onSelect={() => onMove(c.stage, c.ghostedBy)} className="h-10 gap-3">
									<span className={cn('size-3 shrink-0 rounded-[2px]', TONE_SWATCH[c.tone])} aria-hidden />
									{c.label}
								</DropdownMenuItem>
							))}
						</DropdownMenuGroup>
					</Fragment>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

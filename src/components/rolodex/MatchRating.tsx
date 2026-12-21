import { cn } from '@/lib/utils';

/** One paper match. Struck matches have a charred head. */
function Match({ struck, className }: { struck: boolean; className?: string }) {
	return (
		<svg viewBox="0 0 8 24" className={cn('h-5 w-[7px] shrink-0', className)} aria-hidden>
			<rect x="2" y="7" width="4" height="17" rx="1" className={struck ? 'fill-[#5b4a3c] dark:fill-[#7d6a59]' : 'fill-kraft'} />
			<rect x="0.5" y="0.5" width="7" height="9" rx="3.5" className={struck ? 'fill-[#2a2220] dark:fill-[#a8968a]' : 'fill-tomato'} />
			{struck && <path d="M2.5 3.5 Q4 1.5 5.5 3.5" className="fill-none stroke-[#6b5a4a]" strokeWidth="0.8" />}
		</svg>
	);
}

type Props = {
	value: number | null | undefined;
	className?: string;
	matchClassName?: string;
	label?: string;
};

/** Read-only: how many of five matches got struck. */
export function MatchRating({ value, className, matchClassName, label = 'Rating' }: Props) {
	const v = value ?? 0;
	return (
		<span
			className={cn('inline-flex items-end gap-[3px]', className)}
			role="img"
			aria-label={value ? `${label}: ${value} of 5` : `${label}: not rated`}
		>
			{Array.from({ length: 5 }, (_, i) => (
				<Match key={i} struck={i < v} className={matchClassName} />
			))}
		</span>
	);
}

/** Tap a match to strike up to it; tap the last struck one again to clear. */
export function MatchRatingInput({
	value,
	onChange,
	label = 'How did it go?',
	id,
}: {
	value: number | null | undefined;
	onChange: (value: number | null) => void;
	label?: string;
	id?: string;
}) {
	const v = value ?? 0;
	return (
		<div role="radiogroup" aria-label={label} id={id} className="flex items-center gap-1">
			{Array.from({ length: 5 }, (_, i) => {
				const n = i + 1;
				return (
					<button
						key={n}
						type="button"
						role="radio"
						aria-checked={v === n}
						aria-label={`${n} of 5`}
						onClick={() => onChange(v === n ? null : n)}
						className="hover:bg-muted grid size-10 place-items-center rounded-md transition-colors md:size-9"
					>
						<Match struck={n <= v} className="h-6 w-2" />
					</button>
				);
			})}
			<span className="text-muted-foreground ml-1 text-sm tabular">{v ? `${v}/5` : 'Not rated'}</span>
		</div>
	);
}

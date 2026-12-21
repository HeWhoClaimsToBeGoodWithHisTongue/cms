import type { ReactNode } from 'react';
import type { Tone } from '@/lib/domain';
import type { CSSProperties } from 'react';
import { SECOND_INK, TONE_CLASS } from '@/lib/tones';
import { cn } from '@/lib/utils';

type Size = 'lg' | 'md' | 'sm';

const TITLE: Record<Size, string> = {
	lg: 'text-[2.5rem] sm:text-[2.75rem]',
	md: 'text-[1.75rem]',
	sm: 'text-xl',
};

const PAD: Record<Size, string> = {
	lg: 'p-5 pr-4',
	md: 'p-4 pr-3',
	sm: 'p-3 pr-2',
};

/**
 * A planned or kept date, printed as a matchbook cover: flat stock in two inks,
 * the venue in poster type, and the ribbed striker down the right edge. Children
 * can use `text-ink-2` for the second ink (display-size type only).
 */
export function Matchbook({
	tone,
	title,
	size = 'md',
	href,
	onClick,
	label,
	children,
	footer,
	className,
	dimmed,
}: {
	tone: Tone;
	title: string;
	size?: Size;
	href?: string;
	onClick?: () => void;
	/** Accessible name when the cover is a button. */
	label?: string;
	children?: ReactNode;
	footer?: ReactNode;
	className?: string;
	dimmed?: boolean;
}) {
	// The cover is the clickable part; the footer sits beside it so it can hold its own controls.
	const Cover = href ? 'a' : onClick ? 'button' : 'div';
	const interactive = Boolean(href || onClick);
	return (
		<article
			style={{ '--ink-2': SECOND_INK[tone] } as CSSProperties}
			className={cn(
				'group/book relative flex flex-col overflow-hidden rounded-md shadow-[0_14px_28px_-18px_rgb(74_26_29/0.65)] transition-transform duration-200 ease-out',
				interactive && 'has-[>[data-cover]:hover]:-translate-y-0.5',
				dimmed && 'opacity-70 saturate-50',
				className,
			)}
		>
			<Cover
				data-cover
				href={href}
				onClick={onClick}
				type={onClick && !href ? 'button' : undefined}
				aria-label={label}
				className={cn(
					'grid min-h-0 flex-1 grid-cols-[1fr_auto] text-left',
					TONE_CLASS[tone],
					interactive && 'focus-visible:ring-ring/70 cursor-pointer focus-visible:ring-3 focus-visible:outline-none focus-visible:ring-inset',
				)}
			>
				<span className={cn('flex min-w-0 flex-col gap-1.5', PAD[size])}>
					<span
						role="heading"
						aria-level={3}
						className={cn(
							'font-display leading-[0.95] tracking-[0.01em] text-balance uppercase',
							TITLE[size],
							// Small covers print the title in the second ink; larger ones keep it for the date stamp.
							size === 'sm' && 'text-ink-2',
						)}
					>
						{title}
					</span>
					{children}
				</span>
				<span className={cn('striker', size === 'sm' ? 'w-3' : 'w-5')} aria-hidden />
			</Cover>
			{footer && <div className="bg-card text-card-foreground border-x border-b px-3 py-2">{footer}</div>}
		</article>
	);
}

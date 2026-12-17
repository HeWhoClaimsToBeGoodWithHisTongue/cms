import type { ReactNode } from 'react';
import type { Tone } from '@/lib/domain';
import { TONE_CLASS } from '@/lib/tones';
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
 * A planned or kept date, printed as a matchbook cover: flat stock, the venue in
 * poster type, and the ribbed striker down the right edge.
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
	const Root = href ? 'a' : onClick ? 'button' : 'article';
	const interactive = Boolean(href || onClick);
	return (
		<Root
			href={href}
			onClick={onClick}
			type={onClick && !href ? 'button' : undefined}
			aria-label={label}
			className={cn(
				'group/book relative flex flex-col overflow-hidden rounded-md text-left shadow-[0_14px_28px_-18px_rgb(74_26_29/0.65)] transition-transform duration-200 ease-out',
				interactive &&
					'focus-visible:ring-ring/60 cursor-pointer hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:outline-none active:translate-y-0',
				dimmed && 'opacity-70 saturate-50',
				className,
			)}
		>
			<div className={cn('grid min-h-0 flex-1 grid-cols-[1fr_auto]', TONE_CLASS[tone])}>
				<div className={cn('flex min-w-0 flex-col gap-1.5', PAD[size])}>
					<h3 className={cn('font-display leading-[0.95] tracking-[0.01em] text-balance uppercase', TITLE[size])}>
						{title}
					</h3>
					{children}
				</div>
				<div className={cn('striker', size === 'sm' ? 'w-3' : 'w-5')} aria-hidden />
			</div>
			{footer && <div className="bg-card text-card-foreground border-x border-b px-3 py-2">{footer}</div>}
		</Root>
	);
}

import { initials, photoUrl } from '@/lib/client/format';
import { TONE_CLASS, stageTone } from '@/lib/tones';
import { cn } from '@/lib/utils';

const SIZE = {
	sm: { box: 'size-8 text-[11px]', striker: 'w-[3px]' },
	md: { box: 'size-10 text-[13px]', striker: 'w-1' },
	lg: { box: 'size-16 text-lg', striker: 'w-1.5' },
	xl: { box: 'size-24 text-2xl', striker: 'w-2' },
} as const;

/**
 * A person's mark: a tiny matchbook in their stage's stock with initials (or their
 * photo) on the cover and the kraft striker on the edge.
 */
export function PersonAvatar({
	name,
	photoKey,
	stage = 'matched',
	size = 'md',
	className,
}: {
	name: string;
	photoKey?: string | null;
	stage?: string;
	size?: keyof typeof SIZE;
	className?: string;
}) {
	const src = photoUrl(photoKey);
	const s = SIZE[size];
	return (
		<span className={cn('relative inline-flex shrink-0 overflow-hidden rounded-[5px]', s.box, className)}>
			<span className={cn('grid min-w-0 flex-1 place-items-center font-semibold tracking-tight', !src && TONE_CLASS[stageTone(stage)])}>
				{src ? (
					<img src={src} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
				) : (
					<span aria-hidden>{initials(name)}</span>
				)}
			</span>
			<span className={cn('striker shrink-0', s.striker)} aria-hidden />
		</span>
	);
}

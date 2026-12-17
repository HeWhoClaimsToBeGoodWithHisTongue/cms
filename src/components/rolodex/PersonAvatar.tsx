import { initials, photoUrl } from '@/lib/client/format';
import { TONE_CLASS, stageTone } from '@/lib/tones';
import { cn } from '@/lib/utils';

const SIZE = {
	sm: 'size-8 text-xs',
	md: 'size-10 text-sm',
	lg: 'size-16 text-xl',
	xl: 'size-24 text-3xl',
} as const;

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
	return (
		<span
			className={cn(
				'font-display relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full tracking-wide',
				SIZE[size],
				!src && TONE_CLASS[stageTone(stage)],
				className,
			)}
		>
			{src ? (
				<img src={src} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
			) : (
				<span aria-hidden>{initials(name)}</span>
			)}
		</span>
	);
}

import { stageMeta } from '@/lib/domain';
import { TONE_CLASS } from '@/lib/tones';
import { cn } from '@/lib/utils';

export function StageTag({ stage, className }: { stage: string; className?: string }) {
	const meta = stageMeta(stage);
	return (
		<span
			className={cn(
				'inline-flex h-6 items-center rounded-[3px] px-2 text-[11px] font-bold tracking-[0.08em] whitespace-nowrap uppercase',
				TONE_CLASS[meta.tone],
				className,
			)}
		>
			{meta.label}
		</span>
	);
}

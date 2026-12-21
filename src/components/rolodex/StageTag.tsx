import { stageLabel, stageMeta } from '@/lib/domain';
import { TONE_CLASS } from '@/lib/tones';
import { cn } from '@/lib/utils';

/** A stage in its stock. Ghosted reads "They ghosted" or "You ghosted" once that's known. */
export function StageTag({ stage, ghostedBy, className }: { stage: string; ghostedBy?: string | null; className?: string }) {
	const meta = stageMeta(stage);
	return (
		<span
			className={cn(
				'inline-flex h-6 items-center rounded-[3px] px-2 text-[11px] font-bold tracking-[0.08em] whitespace-nowrap uppercase',
				TONE_CLASS[meta.tone],
				className,
			)}
		>
			{stageLabel(stage, ghostedBy)}
		</span>
	);
}

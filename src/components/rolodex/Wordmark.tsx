import { cn } from '@/lib/utils';

export function Wordmark({ className }: { className?: string }) {
	return (
		<span className={cn('font-display text-[1.75rem] leading-none tracking-[0.04em] uppercase', className)}>Rolodex</span>
	);
}

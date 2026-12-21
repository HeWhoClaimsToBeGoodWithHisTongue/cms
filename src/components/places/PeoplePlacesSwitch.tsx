import { cn } from '@/lib/utils';

/** Phones only: People and Places share one bottom-bar tab, split by this switch. */
export function PeoplePlacesSwitch({ active, className }: { active: 'people' | 'places'; className?: string }) {
	const items = [
		{ id: 'people', label: 'People', href: '/people' },
		{ id: 'places', label: 'Places', href: '/places' },
	] as const;
	return (
		<nav aria-label="People and places" className={cn('bg-muted grid h-12 grid-cols-2 gap-1 rounded-md p-1', className)}>
			{items.map((item) => {
				const on = item.id === active;
				return (
					<a
						key={item.id}
						href={item.href}
						aria-current={on ? 'page' : undefined}
						className={cn(
							'grid place-items-center rounded-[4px] text-[0.95rem] font-semibold transition-colors',
							on ? 'bg-card text-foreground border' : 'text-muted-foreground active:text-foreground',
						)}
					>
						{item.label}
					</a>
				);
			})}
		</nav>
	);
}

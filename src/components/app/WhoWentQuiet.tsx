import { actions } from 'astro:actions';
import { Button } from '@/components/ui/button';
import type { GhostedBy } from '@/lib/domain';
import { firstName } from '@/lib/client/format';
import { useAppMutation } from '@/lib/client/mutations';
import { cn } from '@/lib/utils';
import type { Person } from '@/server/db/schema';

/** The name sits mid-sentence so one ending in an initial ("Elena V.") never doubles the full stop. */
export function ghostedToast(name: string, ghostedBy: GhostedBy) {
	return `Filed ${name} under Ghosted: ${ghostedBy === 'them' ? 'they' : 'you'} went quiet.`;
}

/** For someone in Ghosted nobody has said much about: one tap records who went quiet. */
export function WhoWentQuiet({ person, className }: { person: Pick<Person, 'id' | 'name'>; className?: string }) {
	const save = useAppMutation((ghostedBy: GhostedBy) => actions.people.update.orThrow({ id: person.id, ghostedBy }), {
		scopes: ['people'],
		success: (_, ghostedBy) => ghostedToast(person.name, ghostedBy),
	});
	const first = firstName(person.name);
	return (
		<div role="group" aria-labelledby={`quiet-${person.id}`} className={cn('flex flex-col gap-2', className)}>
			<p id={`quiet-${person.id}`} className="text-sm font-medium">
				Who went quiet?
			</p>
			<div className="flex gap-2">
				<Button
					variant="outline"
					className="bg-card min-w-0 flex-1"
					disabled={save.isPending}
					onClick={() => save.mutate('them')}
					aria-label={`${person.name} went quiet`}
				>
					<span className="truncate">{first}</span>
				</Button>
				<Button
					variant="outline"
					className="bg-card min-w-0 flex-1"
					disabled={save.isPending}
					onClick={() => save.mutate('me')}
					aria-label={`You went quiet on ${person.name}`}
				>
					You
				</Button>
			</div>
		</div>
	);
}

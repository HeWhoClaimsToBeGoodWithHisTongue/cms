import { useQuery } from '@tanstack/react-query';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { peopleQuery } from '@/lib/client/query';

export const NOBODY = '__nobody__';

export function PersonPicker({
	id,
	value,
	onChange,
	allowNone,
	invalid,
}: {
	id: string;
	value: string;
	onChange: (id: string) => void;
	allowNone?: boolean;
	invalid?: boolean;
}) {
	const { data: people = [], isPending } = useQuery(peopleQuery());
	const active = people.filter((p) => p.stage !== 'ended' && p.stage !== 'ghosted');
	const rest = people.filter((p) => p.stage === 'ended' || p.stage === 'ghosted');
	return (
		<Select value={value || (allowNone ? NOBODY : undefined)} onValueChange={onChange} disabled={isPending}>
			<SelectTrigger id={id} className="w-full" aria-invalid={invalid}>
				<SelectValue placeholder={people.length ? 'Choose someone' : 'Add someone first'} />
			</SelectTrigger>
			<SelectContent>
				{allowNone && <SelectItem value={NOBODY}>Nobody in particular</SelectItem>}
				{active.map((p) => (
					<SelectItem key={p.id} value={p.id}>
						{p.name}
					</SelectItem>
				))}
				{rest.map((p) => (
					<SelectItem key={p.id} value={p.id} className="text-muted-foreground">
						{p.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

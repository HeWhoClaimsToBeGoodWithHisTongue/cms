import { AlarmClock, CalendarPlus, MapPinPlus, Plus, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useQuickActions } from './QuickActions';

/** The mustard "+" that adds a person, a date, a reminder or a place from anywhere. */
export function AddMenu({ tone }: { tone: 'shell' | 'page' }) {
	const quick = useQuickActions();
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					size={tone === 'shell' ? 'icon' : 'default'}
					className={cn(
						'bg-mustard text-on-mustard hover:bg-mustard/85',
						tone === 'page' && 'gap-1.5 pr-4 pl-3 font-semibold',
					)}
					aria-label="Add"
				>
					<Plus className="size-5" strokeWidth={2.5} />
					{tone === 'page' && 'Add'}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="w-52">
				<DropdownMenuItem onSelect={() => quick.openPerson()} className="h-10 gap-3">
					<UserPlus /> New person
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => quick.openOuting()} className="h-10 gap-3">
					<CalendarPlus /> Plan a date
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => quick.openReminder()} className="h-10 gap-3">
					<AlarmClock /> Reminder
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={() => quick.openVenue()} className="h-10 gap-3">
					<MapPinPlus /> New place
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

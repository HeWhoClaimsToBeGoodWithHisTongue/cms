import { useQuery } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { AlarmClock, Bell, BellRing, Check, Clock3 } from 'lucide-react';
import { useState } from 'react';
import { PersonAvatar } from '@/components/rolodex/PersonAvatar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { whenLabel } from '@/lib/client/format';
import { useAppMutation } from '@/lib/client/mutations';
import { activeRemindersQuery } from '@/lib/client/query';
import { cn } from '@/lib/utils';
import type { ReminderWithPerson } from '@/server/services/reminders';
import { useQuickActions } from './QuickActions';

export function ReminderInbox({ tone }: { tone: 'shell' | 'page' }) {
	const [open, setOpen] = useState(false);
	const { data = [] } = useQuery(activeRemindersQuery());
	const fired = data.filter((r) => r.firedAt != null);
	const upcoming = data.filter((r) => r.firedAt == null);
	const count = fired.length;

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					variant="ghost"
					size="icon"
					className={cn(
						'relative',
						tone === 'shell'
							? 'text-shell-foreground hover:text-shell-foreground aria-expanded:text-shell-foreground hover:bg-white/10 aria-expanded:bg-white/15'
							: 'border-border border bg-card',
					)}
					aria-label={count ? `Reminders, ${count} need you` : 'Reminders'}
				>
					{count ? <BellRing className="size-5" /> : <Bell className="size-5" />}
					{count > 0 && (
						<span className="bg-tomato text-on-tomato absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold tabular">
							{count}
						</span>
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" sideOffset={8} className="w-[min(24rem,calc(100vw-1.5rem))] p-0">
				<div className="flex items-center justify-between border-b px-4 py-3">
					<h2 className="font-display text-lg tracking-[0.04em] uppercase">Reminders</h2>
					<NewReminderButton onDone={() => setOpen(false)} />
				</div>
				<div className="max-h-[min(28rem,70dvh)] overflow-y-auto">
					{data.length === 0 ? (
						<p className="text-muted-foreground px-4 py-8 text-center text-sm text-pretty">
							Nothing to chase. Enjoy the quiet while it lasts.
						</p>
					) : (
						<>
							{fired.length > 0 && <Group title="Needs you" items={fired} onNavigate={() => setOpen(false)} />}
							{upcoming.length > 0 && <Group title="This week" items={upcoming} onNavigate={() => setOpen(false)} />}
						</>
					)}
				</div>
			</PopoverContent>
		</Popover>
	);
}

function NewReminderButton({ onDone }: { onDone: () => void }) {
	const quick = useQuickActions();
	return (
		<Button
			variant="ghost"
			size="sm"
			className="gap-1.5"
			onClick={() => {
				onDone();
				quick.openReminder();
			}}
		>
			<AlarmClock /> New
		</Button>
	);
}

function Group({ title, items, onNavigate }: { title: string; items: ReminderWithPerson[]; onNavigate: () => void }) {
	return (
		<section className="py-1">
			<h3 className="text-muted-foreground px-4 pt-2 pb-1 text-xs font-semibold">{title}</h3>
			<ul>
				{items.map((r) => (
					<ReminderRow key={r.id} reminder={r} onNavigate={onNavigate} />
				))}
			</ul>
		</section>
	);
}

function ReminderRow({ reminder, onNavigate }: { reminder: ReminderWithPerson; onNavigate: () => void }) {
	const dismiss = useAppMutation(() => actions.reminders.dismiss.orThrow({ id: reminder.id }), { scopes: ['reminders'] });
	const snooze = useAppMutation(() => actions.reminders.snooze.orThrow({ id: reminder.id }), {
		scopes: ['reminders'],
		success: 'Snoozed until tomorrow',
	});
	const busy = dismiss.isPending || snooze.isPending;

	return (
		<li className={cn('flex gap-3 px-4 py-2.5', busy && 'opacity-50')}>
			{reminder.personName ? (
				<a href={`/people/${reminder.personId}`} onClick={onNavigate} className="shrink-0 rounded-full">
					<PersonAvatar name={reminder.personName} photoKey={reminder.personPhotoKey} stage={reminder.personStage ?? undefined} size="sm" />
				</a>
			) : (
				<span className="bg-muted text-muted-foreground grid size-8 shrink-0 place-items-center rounded-full">
					<AlarmClock className="size-4" />
				</span>
			)}
			<div className="min-w-0 flex-1">
				<p className="text-sm leading-snug font-medium text-pretty">{reminder.message}</p>
				<p className="text-muted-foreground mt-0.5 text-xs">{whenLabel(reminder.dueAt)}</p>
			</div>
			{reminder.firedAt != null && (
				<div className="flex shrink-0 items-start gap-1">
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Snooze a day"
						title="Snooze a day"
						disabled={busy}
						onClick={() => snooze.mutate(undefined)}
					>
						<Clock3 />
					</Button>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Done"
						title="Done"
						disabled={busy}
						onClick={() => dismiss.mutate(undefined)}
					>
						<Check />
					</Button>
				</div>
			)}
		</li>
	);
}

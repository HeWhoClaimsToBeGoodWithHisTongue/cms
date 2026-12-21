import { HydrationBoundary, QueryClientProvider, useQuery, type DehydratedState } from '@tanstack/react-query';
import {
	CalendarDays,
	ChartColumn,
	Columns3,
	Flame,
	House,
	LogOut,
	MapPin,
	Monitor,
	Moon,
	Sun,
	Users,
	type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Wordmark } from '@/components/rolodex/Wordmark';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { connectLive } from '@/lib/client/live';
import { getQueryClient, peopleQuery } from '@/lib/client/query';
import { useTheme } from '@/lib/client/theme';
import { cn } from '@/lib/utils';
import { AddMenu } from './AddMenu';
import { QuickActionsProvider, useQuickActions } from './QuickActions';
import { ReminderInbox } from './ReminderInbox';

export type Section = 'today' | 'people' | 'places' | 'board' | 'calendar' | 'stats';

type NavItem = { id: Section; label: string; href: string; icon: LucideIcon; railOnly?: boolean };

const NAV: NavItem[] = [
	{ id: 'today', label: 'Today', href: '/', icon: Flame },
	{ id: 'people', label: 'People', href: '/people', icon: Users },
	// On phones Places sits behind the People | Places switch, so the bottom bar keeps five tabs.
	{ id: 'places', label: 'Places', href: '/places', icon: MapPin, railOnly: true },
	{ id: 'board', label: 'Board', href: '/board', icon: Columns3 },
	{ id: 'calendar', label: 'Calendar', href: '/calendar', icon: CalendarDays },
	{ id: 'stats', label: 'Stats', href: '/stats', icon: ChartColumn },
];

export function AppShell({
	active,
	title,
	actions,
	state,
	titleOnMobile = true,
	children,
}: {
	active: Section | null;
	/** Page heading; omit when the page draws its own. */
	title?: string;
	/** Page-level buttons beside the heading. */
	actions?: ReactNode;
	state?: DehydratedState;
	/** Today draws straight into its first matchbook on phones. */
	titleOnMobile?: boolean;
	children: ReactNode;
}) {
	const [client] = useState(getQueryClient);

	return (
		<QueryClientProvider client={client}>
				<HydrationBoundary state={state}>
					<TooltipProvider delayDuration={300}>
						<QuickActionsProvider>
							<LiveBridge />
							<div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
								<Rail active={active} />
								<div className="flex min-w-0 flex-col">
									<MobileHeader />
									<main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-32 sm:px-6 md:px-8 md:pt-8 md:pb-12">
										{(title || actions) && (
											<div
												className={cn(
													'mb-5 items-end justify-between gap-3 md:mb-7',
													titleOnMobile ? 'flex' : 'hidden md:flex',
												)}
											>
												{title && (
													<h1 className="font-display text-[2rem] leading-none tracking-[0.02em] uppercase md:text-[2.5rem]">
														{title}
													</h1>
												)}
												<div className="flex items-center gap-2">
													{actions}
													<div className="hidden items-center gap-2 md:flex">
														<ReminderInbox tone="page" />
														<AddMenu tone="page" />
													</div>
												</div>
											</div>
										)}
										{children}
									</main>
								</div>
							</div>
							<BottomNav active={active} />
							<Toaster position="top-center" richColors closeButton />
						</QuickActionsProvider>
					</TooltipProvider>
				</HydrationBoundary>
			</QueryClientProvider>
	);
}

/** Opens the live socket once per tab and turns fired reminders into toasts. */
function LiveBridge() {
	useEffect(() => {
		const client = getQueryClient();
		return connectLive(client, ({ reminders }) => {
			for (const reminder of reminders) {
				toast(reminder.message, {
					description: reminder.kind === 'nudge' ? 'A little nudge from Rolodex' : 'Reminder',
					duration: 10_000,
					action: reminder.personId
						? { label: 'Open', onClick: () => window.location.assign(`/people/${reminder.personId}`) }
						: undefined,
				});
			}
		});
	}, []);
	return null;
}

/** Shown while the fictional seed people (tagged `sample`) are still in the book. */
function useSampleData() {
	const { data } = useQuery(peopleQuery());
	return Boolean(data?.some((p) => p.tags.includes('sample')));
}

function SampleChip({ className }: { className?: string }) {
	return (
		<span
			className={cn(
				'border-shell-muted/40 text-shell-muted rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase',
				className,
			)}
			title="These people and dates are made up. Delete them when you start your own."
		>
			Sample data
		</span>
	);
}

function MobileHeader() {
	const sample = useSampleData();
	return (
		<header className="bg-shell text-shell-foreground pt-safe sticky top-0 z-30 md:hidden">
			<div className="flex h-14 items-center justify-between gap-2 pr-2 pl-4">
				<a href="/" className="flex items-center gap-2 rounded-sm focus-visible:outline-offset-4">
					<Wordmark />
					{sample && <SampleChip />}
				</a>
				<div className="flex items-center gap-1">
					<ReminderInbox tone="shell" />
					<AddMenu tone="shell" />
				</div>
			</div>
		</header>
	);
}

function Rail({ active }: { active: Section | null }) {
	const sample = useSampleData();
	return (
		<aside className="bg-shell text-shell-foreground sticky top-0 hidden h-dvh flex-col px-3 py-6 md:flex">
			<a href="/" className="mb-8 flex flex-col items-start gap-2 rounded-sm px-3">
				<Wordmark className="text-[2rem]" />
				{sample && <SampleChip />}
			</a>
			<nav aria-label="Main" className="flex flex-col gap-0.5">
				{NAV.map((item) => (
					<a
						key={item.id}
						href={item.href}
						aria-current={item.id === active ? 'page' : undefined}
						className={cn(
							'flex h-10 items-center gap-3 rounded-md px-3 text-[0.95rem] font-medium transition-colors',
							item.id === active
								? 'bg-sidebar-accent text-shell-active'
								: 'text-shell-muted hover:bg-sidebar-accent/60 hover:text-shell-foreground',
						)}
					>
						<item.icon className="size-[18px]" strokeWidth={item.id === active ? 2.4 : 2} />
						{item.label}
					</a>
				))}
			</nav>
			<div className="mt-auto flex flex-col gap-1">
				<HomeTravelButton />
				<ThemeSwitch />
				<form method="post" action="/logout">
					<button
						type="submit"
						className="text-shell-muted hover:bg-sidebar-accent/60 hover:text-shell-foreground flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors"
					>
						<LogOut className="size-[18px]" />
						Lock the book
					</button>
				</form>
			</div>
		</aside>
	);
}

function HomeTravelButton() {
	const quick = useQuickActions();
	return (
		<button
			type="button"
			onClick={() => quick.openHomeTravel()}
			className="text-shell-muted hover:bg-sidebar-accent/60 hover:text-shell-foreground mb-1 flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors"
		>
			<House className="size-[18px]" />
			Home &amp; travel
		</button>
	);
}

function ThemeSwitch() {
	const { theme, setTheme } = useTheme();
	const options = [
		{ id: 'light', icon: Sun, label: 'Light' },
		{ id: 'dark', icon: Moon, label: 'Dark' },
		{ id: 'system', icon: Monitor, label: 'Match system' },
	] as const;
	return (
		<div role="radiogroup" aria-label="Theme" className="bg-sidebar-accent/50 mb-2 grid grid-cols-3 gap-1 rounded-md p-1">
			{options.map((o) => (
				<button
					key={o.id}
					type="button"
					role="radio"
					aria-checked={theme === o.id}
					aria-label={o.label}
					title={o.label}
					onClick={() => setTheme(o.id)}
					className={cn(
						'grid h-8 place-items-center rounded-[4px] transition-colors',
						theme === o.id ? 'bg-shell text-shell-active' : 'text-shell-muted hover:text-shell-foreground',
					)}
				>
					<o.icon className="size-4" />
				</button>
			))}
		</div>
	);
}

function BottomNav({ active }: { active: Section | null }) {
	return (
		<nav
			aria-label="Main"
			className="bg-shell text-shell-muted pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-white/5 md:hidden"
		>
			<div className="grid h-16 grid-cols-5">
				{NAV.filter((item) => !item.railOnly).map((item) => {
					const on = item.id === active || (item.id === 'people' && active === 'places');
					return (
						<a
							key={item.id}
							href={item.href}
							aria-current={on ? 'page' : undefined}
							className={cn(
								'flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors',
								on ? 'text-shell-active' : 'active:text-shell-foreground',
							)}
						>
							<item.icon className="size-[22px]" strokeWidth={on ? 2.4 : 1.9} />
							{item.label}
						</a>
					);
				})}
			</div>
		</nav>
	);
}

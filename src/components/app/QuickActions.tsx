import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { HomeTravelSheet } from '@/components/places/HomeTravelSheet';
import { VenueSheet, type VenueSheetOptions } from '@/components/places/VenueSheet';
import type { Outing, Person } from '@/server/db/schema';
import { OutingSheet, type OutingSheetOptions } from './forms/OutingSheet';
import { PersonSheet } from './forms/PersonSheet';
import { ReminderSheet, type ReminderSheetOptions } from './forms/ReminderSheet';

type QuickActions = {
	openPerson: (person?: Person) => void;
	openOuting: (options?: OutingSheetOptions) => void;
	openReminder: (options?: ReminderSheetOptions) => void;
	openVenue: (options?: VenueSheetOptions) => void;
	openHomeTravel: () => void;
};

const Context = createContext<QuickActions | null>(null);

export function useQuickActions() {
	const value = useContext(Context);
	if (!value) throw new Error('useQuickActions must be used inside AppShell');
	return value;
}

type Open =
	| { kind: 'person'; person?: Person }
	| { kind: 'outing'; options: OutingSheetOptions }
	| { kind: 'reminder'; options: ReminderSheetOptions }
	| { kind: 'venue'; options: VenueSheetOptions }
	| { kind: 'home' }
	| null;

/** Hosts the create/edit sheets so any screen can open them. */
export function QuickActionsProvider({ children }: { children: ReactNode }) {
	const [open, setOpen] = useState<Open>(null);
	// Bumped on each open so a sheet re-initialises its form for the new subject.
	const [nonce, setNonce] = useState(0);

	const show = useCallback((next: Open) => {
		setNonce((n) => n + 1);
		setOpen(next);
	}, []);
	const close = useCallback(() => setOpen(null), []);

	const value = useMemo<QuickActions>(
		() => ({
			openPerson: (person) => show({ kind: 'person', person }),
			openOuting: (options = {}) => show({ kind: 'outing', options }),
			openReminder: (options = {}) => show({ kind: 'reminder', options }),
			openVenue: (options = {}) => show({ kind: 'venue', options }),
			openHomeTravel: () => show({ kind: 'home' }),
		}),
		[show],
	);

	return (
		<Context.Provider value={value}>
			{children}
			<PersonSheet
				key={`p${nonce}`}
				open={open?.kind === 'person'}
				person={open?.kind === 'person' ? open.person : undefined}
				onClose={close}
			/>
			<OutingSheet
				key={`o${nonce}`}
				open={open?.kind === 'outing'}
				options={open?.kind === 'outing' ? open.options : {}}
				onClose={close}
			/>
			<ReminderSheet
				key={`r${nonce}`}
				open={open?.kind === 'reminder'}
				options={open?.kind === 'reminder' ? open.options : {}}
				onClose={close}
			/>
			<VenueSheet
				key={`v${nonce}`}
				open={open?.kind === 'venue'}
				options={open?.kind === 'venue' ? open.options : {}}
				onClose={close}
			/>
			<HomeTravelSheet key={`h${nonce}`} open={open?.kind === 'home'} onClose={close} />
		</Context.Provider>
	);
}

export type { Outing, Person };

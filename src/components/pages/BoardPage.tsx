import type { DehydratedState } from '@tanstack/react-query';
import { useState } from 'react';
import { AppShell } from '@/components/app/AppShell';
import { Board } from '@/components/board/Board';
import { Switch } from '@/components/ui/switch';

const EXITS_KEY = 'rolodex:board:exits';

function readShowExits() {
	try {
		return localStorage.getItem(EXITS_KEY) !== 'hidden';
	} catch {
		return true;
	}
}

export default function BoardPage({ state }: { state?: DehydratedState }) {
	const [showExits, setShowExits] = useState(readShowExits);

	const toggle = (show: boolean) => {
		setShowExits(show);
		try {
			if (show) localStorage.removeItem(EXITS_KEY);
			else localStorage.setItem(EXITS_KEY, 'hidden');
		} catch {
			// Private mode: the choice just lasts until reload.
		}
	};

	return (
		<AppShell
			active="board"
			title="Board"
			state={state}
			actions={
				<label className="text-muted-foreground hover:text-foreground flex h-10 cursor-pointer items-center gap-2.5 rounded-md pr-1 pl-2 text-sm font-medium select-none">
					<Switch checked={showExits} onCheckedChange={toggle} />
					Show exits
				</label>
			}
		>
			<Board showExits={showExits} />
		</AppShell>
	);
}

import type { FormEvent, ReactNode } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

/** A bottom sheet on phones and a side sheet on desktop, wrapping a form. */
export function FormSheet({
	open,
	onClose,
	title,
	description,
	onSubmit,
	footer,
	children,
}: {
	open: boolean;
	onClose: () => void;
	title: string;
	description?: string;
	onSubmit: () => void;
	footer: ReactNode;
	children: ReactNode;
}) {
	const mobile = useIsMobile();
	const submit = (e: FormEvent) => {
		e.preventDefault();
		e.stopPropagation();
		onSubmit();
	};
	return (
		<Sheet open={open} onOpenChange={(next) => !next && onClose()}>
			<SheetContent
				side={mobile ? 'bottom' : 'right'}
				className={cn('gap-0 p-0', mobile ? 'max-h-[92dvh] rounded-t-xl' : 'w-full sm:max-w-md')}
			>
				<form onSubmit={submit} className="flex min-h-0 flex-1 flex-col" noValidate>
					<SheetHeader className="border-b px-5 pt-5 pb-4">
						<SheetTitle className="font-display text-2xl leading-none font-normal tracking-[0.03em] uppercase">
							{title}
						</SheetTitle>
						{description && <SheetDescription>{description}</SheetDescription>}
					</SheetHeader>
					<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
					<SheetFooter className="pb-safe bg-popover flex-row gap-2 border-t px-5 py-3 sm:justify-end">{footer}</SheetFooter>
				</form>
			</SheetContent>
		</Sheet>
	);
}

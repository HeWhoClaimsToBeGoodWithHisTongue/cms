import { useForm } from '@tanstack/react-form';
import { actions } from 'astro:actions';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { DAY_MS } from '@/lib/domain';
import { fromDateTimeInputs, toDateInput } from '@/lib/client/format';
import { useAppMutation } from '@/lib/client/mutations';
import { FormSheet } from './FormSheet';
import { FormField } from './fields';
import { NOBODY, PersonPicker } from './PersonPicker';

export type ReminderSheetOptions = { personId?: string; day?: number };

export function ReminderSheet({
	open,
	options,
	onClose,
}: {
	open: boolean;
	options: ReminderSheetOptions;
	onClose: () => void;
}) {
	const save = useAppMutation(
		(input: { personId: string | null; message: string; dueAt: number }) => actions.reminders.create.orThrow(input),
		{ scopes: ['reminders'], success: "Got it. I'll remind you.", onSuccess: onClose },
	);

	const form = useForm({
		defaultValues: {
			personId: options.personId ?? '',
			message: '',
			date: toDateInput(options.day ?? Date.now() + DAY_MS),
			time: '10:00',
		},
		onSubmit: async ({ value }) => {
			await save
				.mutateAsync({
					personId: value.personId && value.personId !== NOBODY ? value.personId : null,
					message: value.message.trim(),
					dueAt: fromDateTimeInputs(value.date, value.time),
				})
				.catch(() => undefined);
		},
	});

	return (
		<FormSheet
			open={open}
			onClose={onClose}
			title="Reminder"
			onSubmit={form.handleSubmit}
			footer={
				<>
					<Button type="button" variant="outline" onClick={onClose} className="flex-1 sm:flex-none">
						Cancel
					</Button>
					<form.Subscribe selector={(s) => s.isSubmitting}>
						{(submitting) => (
							<Button type="submit" disabled={submitting} className="flex-1 sm:flex-none">
								{submitting ? 'Saving…' : 'Remind me'}
							</Button>
						)}
					</form.Subscribe>
				</>
			}
		>
			<FieldGroup className="gap-5">
				<form.Field name="message" validators={{ onChange: z.string().trim().min(1, 'Remind you about what?').max(280) }}>
					{(field) => (
						<FormField field={field} label="Remind me to">
							<Input
								id={field.name}
								autoFocus
								autoComplete="off"
								placeholder="Book the table for Saturday"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(e) => field.handleChange(e.target.value)}
								aria-invalid={field.state.meta.isTouched && field.state.meta.errors.length > 0}
							/>
						</FormField>
					)}
				</form.Field>
				<div className="grid grid-cols-[1fr_7.5rem] gap-3">
					<form.Field name="date">
						{(field) => (
							<FormField field={field} label="Day">
								<Input id={field.name} type="date" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />
							</FormField>
						)}
					</form.Field>
					<form.Field name="time">
						{(field) => (
							<FormField field={field} label="Time">
								<Input id={field.name} type="time" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />
							</FormField>
						)}
					</form.Field>
				</div>
				<form.Field name="personId">
					{(field) => (
						<FormField field={field} label="About">
							<PersonPicker id={field.name} value={field.state.value} onChange={(v) => field.handleChange(v)} allowNone />
						</FormField>
					)}
				</form.Field>
			</FieldGroup>
		</FormSheet>
	);
}

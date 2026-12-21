import type { AnyFieldApi } from '@tanstack/react-form';
import type { ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';

/** Label + control + error for a TanStack Form field. */
export function FormField({
	field,
	label,
	description,
	children,
	className,
}: {
	field: AnyFieldApi;
	label: string;
	description?: string;
	children: ReactNode;
	className?: string;
}) {
	const errors = field.state.meta.isTouched ? field.state.meta.errors : [];
	return (
		<Field data-invalid={errors.length > 0 || undefined} className={className}>
			<FieldLabel htmlFor={field.name}>{label}</FieldLabel>
			{children}
			{description && <FieldDescription>{description}</FieldDescription>}
			<FieldError errors={errors.map((e) => (typeof e === 'string' ? { message: e } : e))} />
		</Field>
	);
}

export const blankToNull = (v: string) => (v.trim() === '' ? null : v.trim());

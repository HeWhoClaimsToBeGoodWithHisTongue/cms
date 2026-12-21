import { useForm } from '@tanstack/react-form';
import { useQuery } from '@tanstack/react-query';
import { actions } from 'astro:actions';
import { FormSheet } from '@/components/app/forms/FormSheet';
import { FormField } from '@/components/app/forms/fields';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAppMutation } from '@/lib/client/mutations';
import { settingsQuery } from '@/lib/client/query';
import { DEFAULT_DATE_MINUTES, TRAVEL_MODES, type TravelMode } from '@/lib/domain';
import { durationLabel } from '@/lib/geo';
import type { HomeBase } from '@/lib/schemas';
import { PinField, type Pin } from './PinField';

const LENGTHS = [60, 90, 120, 150, 180, 240];

type Values = { label: string; pin: Pin; travelMode: TravelMode; dateMinutes: number };

/** Where trips start, how you get about, and how long a date usually runs. */
export function HomeTravelSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
	const settings = useQuery(settingsQuery());
	if (!settings.data) {
		return (
			<FormSheet
				open={open}
				onClose={onClose}
				title="Home & travel"
				onSubmit={() => undefined}
				footer={
					<Button type="button" variant="outline" onClick={onClose} className="flex-1 sm:flex-none">
						Cancel
					</Button>
				}
			>
				<div className="flex flex-col gap-4">
					<Skeleton className="h-10 rounded-md" />
					<Skeleton className="h-28 rounded-md" />
					<Skeleton className="h-10 rounded-md" />
				</div>
			</FormSheet>
		);
	}
	return <HomeTravelForm open={open} onClose={onClose} initial={settings.data} mapsEnabled={settings.data.mapsEnabled} />;
}

function HomeTravelForm({
	open,
	onClose,
	initial,
	mapsEnabled,
}: {
	open: boolean;
	onClose: () => void;
	initial: { home: HomeBase | null; travelMode: TravelMode; dateMinutes: number };
	mapsEnabled: boolean;
}) {
	const save = useAppMutation((patch: Parameters<typeof actions.settings.update.orThrow>[0]) => actions.settings.update.orThrow(patch), {
		scopes: ['settings', 'outings', 'venues'],
		success: 'Saved',
		onSuccess: onClose,
	});

	const form = useForm({
		defaultValues: {
			label: initial.home?.label ?? '',
			pin: {
				lat: initial.home?.lat ?? null,
				lng: initial.home?.lng ?? null,
				provider: initial.home?.provider ?? null,
				providerPlaceId: initial.home?.providerPlaceId ?? null,
			},
			travelMode: initial.travelMode,
			dateMinutes: initial.dateMinutes ?? DEFAULT_DATE_MINUTES,
		} as Values,
		onSubmit: async ({ value }) => {
			const { lat, lng, provider, providerPlaceId } = value.pin;
			const home =
				lat != null && lng != null
					? {
							label: value.label.trim() || 'Home',
							lat,
							lng,
							provider: provider ?? 'manual',
							providerPlaceId: provider === 'google' ? providerPlaceId : null,
							geocodedAt: provider === 'google' ? Date.now() : null,
						}
					: null;
			await save.mutateAsync({ home, travelMode: value.travelMode, dateMinutes: value.dateMinutes }).catch(() => undefined);
		},
	});

	return (
		<FormSheet
			open={open}
			onClose={onClose}
			title="Home & travel"
			description="Used for travel times between dates and from home."
			onSubmit={form.handleSubmit}
			footer={
				<>
					<Button type="button" variant="outline" onClick={onClose} className="flex-1 sm:flex-none">
						Cancel
					</Button>
					<form.Subscribe selector={(st) => st.isSubmitting}>
						{(submitting) => (
							<Button type="submit" disabled={submitting} className="flex-1 sm:flex-none">
								{submitting ? 'Saving…' : 'Save'}
							</Button>
						)}
					</form.Subscribe>
				</>
			}
		>
			<FieldGroup className="gap-5">
				<form.Field name="label">
					{(field) => (
						<FormField field={field} label="Home" description="Only a starting point for travel times. A neighbourhood is plenty.">
							<Input
								id={field.name}
								autoComplete="off"
								placeholder="Home"
								value={field.state.value}
								onChange={(e) => field.handleChange(e.target.value)}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Field name="pin">
					{(field) => (
						<FormField field={field} label="Home pin">
							<PinField
								id={field.name}
								value={field.state.value}
								onChange={(pin, extras) => {
									field.handleChange(pin);
									if (extras?.name && !form.getFieldValue('label').trim()) form.setFieldValue('label', extras.name);
								}}
							/>
						</FormField>
					)}
				</form.Field>

				<form.Field name="travelMode">
					{(field) => (
						<FormField field={field} label="Getting about">
							<ToggleGroup
								id={field.name}
								type="single"
								variant="outline"
								value={field.state.value}
								onValueChange={(v) => v && field.handleChange(v as TravelMode)}
								className="grid w-full grid-cols-2"
							>
								{TRAVEL_MODES.map((m) => (
									<ToggleGroupItem key={m.id} value={m.id} className="h-10 md:h-9">
										{m.label}
									</ToggleGroupItem>
								))}
							</ToggleGroup>
						</FormField>
					)}
				</form.Field>

				<form.Field name="dateMinutes">
					{(field) => (
						<FormField field={field} label="A date usually lasts" description="Used when a date has no end time.">
							<Select value={String(field.state.value)} onValueChange={(v) => field.handleChange(Number(v))}>
								<SelectTrigger id={field.name} className="w-full">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{LENGTHS.map((m) => (
										<SelectItem key={m} value={String(m)}>
											{durationLabel(m)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</FormField>
					)}
				</form.Field>

				<p className="text-muted-foreground text-sm text-pretty">
					{mapsEnabled
						? 'Google Maps is connected: travel times come from real routes.'
						: "Google Maps isn't connected yet, so travel times are rough guesses from distance. Add a MAPS_API_KEY to switch on real routes and place search."}
				</p>
			</FieldGroup>
		</FormSheet>
	);
}

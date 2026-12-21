import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isActionError } from 'astro:actions';
import { toast } from 'sonner';
import type { Scope } from '../../server/hub';

export function errorMessage(error: unknown) {
	if (isActionError(error)) {
		if (error.code === 'UNAUTHORIZED') return 'Your session ended. Sign in again.';
		return error.message;
	}
	if (error instanceof Error) return error.message;
	return 'Something went wrong';
}

/**
 * A mutation that toasts its failures and refreshes the named caches on success.
 * Other tabs refresh through the live socket.
 */
export function useAppMutation<TInput, TOutput>(
	fn: (input: TInput) => Promise<TOutput>,
	{
		scopes,
		success,
		onSuccess,
	}: {
		scopes: Scope[];
		success?: string | ((output: TOutput, input: TInput) => string | null);
		onSuccess?: (output: TOutput, input: TInput) => void;
	},
) {
	const client = useQueryClient();
	return useMutation({
		mutationFn: fn,
		onSuccess: (output, input) => {
			for (const scope of [...scopes, 'stats'] as const) client.invalidateQueries({ queryKey: [scope] });
			const message = typeof success === 'function' ? success(output, input) : success;
			if (message) toast.success(message);
			onSuccess?.(output, input);
		},
		onError: (error) => toast.error(errorMessage(error)),
	});
}

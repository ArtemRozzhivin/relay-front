import type { RelayError } from '@/shared/types';
import { toast } from '@/shared/ui';

import { getErrorMessage } from './api-error';

interface ToastRequestFailureOptions {
	handledCodes: readonly string[];
	// The error middleware toasts a mutation that got no answer, but never a query.
	toastNetworkFailure?: boolean;
}

export function toastRequestFailure(
	error: RelayError,
	{ handledCodes, toastNetworkFailure = false }: ToastRequestFailureOptions,
): void {
	// Aborted when the session ended: the page that sent it is gone.
	if (error.kind === 'aborted') return;
	if (error.kind === 'network' && !toastNetworkFailure) return;
	if (handledCodes.includes(error.code)) return;
	toast.error(getErrorMessage(error));
}

import type { Middleware, UnknownAction } from '@reduxjs/toolkit';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { toast } from '@/shared/ui';

import { api } from './api';
import { getRelayError } from './api-error';

const MUTATION_REJECTED_TYPE = `${api.reducerPath}/executeMutation/rejected`;

// Sonner replaces a toast that has the same id: mutations failing together
// while offline show one message, not one each.
const NETWORK_TOAST_ID = 'relay-network-error';

const isMutationRejected = (
	action: unknown,
): action is UnknownAction & { payload?: unknown } =>
	typeof action === 'object' &&
	action !== null &&
	(action as { type?: unknown }).type === MUTATION_REJECTED_TYPE;

/**
 * Toasts "Can't reach Relay. Check your connection." when a **mutation** got
 * no answer at all (X-ERR-04, T0-07). A failed query shows the same copy
 * inline, in its `ErrorState` (U2), so queries are left alone; mutation hooks
 * don't toast a `network` error themselves, so it is shown once.
 */
export const fetchErrorToastMiddleware: Middleware =
	() => (next) => (action: unknown) => {
		if (
			isMutationRejected(action) &&
			getRelayError(action.payload).kind === 'network'
		) {
			toast.error(NETWORK_ERROR_MESSAGE, { id: NETWORK_TOAST_ID });
		}
		return next(action);
	};

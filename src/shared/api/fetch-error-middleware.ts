import type { Middleware, UnknownAction } from '@reduxjs/toolkit';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { toast } from '@/shared/ui';

import { api } from './api';
import { getRelayError } from './api-error';

const MUTATION_REJECTED_TYPE = `${api.reducerPath}/executeMutation/rejected`;

// One id, so Sonner shows one toast for mutations failing together, not one each.
const NETWORK_TOAST_ID = 'relay-network-error';

const isMutationRejected = (
	action: unknown,
): action is UnknownAction & { payload?: unknown } =>
	typeof action === 'object' &&
	action !== null &&
	(action as { type?: unknown }).type === MUTATION_REJECTED_TYPE;

// Mutations only: a failed query shows this copy inline, in its ErrorState.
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

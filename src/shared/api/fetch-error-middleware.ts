import type { Middleware } from '@reduxjs/toolkit';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { isRecord } from '@/shared/lib';
import { toast } from '@/shared/ui';

import { api } from './api';
import { getRelayError } from './api-error';

const MUTATION_REJECTED_TYPE = `${api.reducerPath}/executeMutation/rejected`;

const FULFILLED_TYPES: ReadonlySet<unknown> = new Set([
	`${api.reducerPath}/executeQuery/fulfilled`,
	`${api.reducerPath}/executeMutation/fulfilled`,
]);

const REJECTED_TYPES: ReadonlySet<unknown> = new Set([
	`${api.reducerPath}/executeQuery/rejected`,
	MUTATION_REJECTED_TYPE,
]);

// One id, so Sonner shows one toast for mutations failing together, not one each.
const NETWORK_TOAST_ID = 'relay-network-error';

// Its data or its own error: either way Relay was reached again.
const isRelayAnswer = (action: Record<string, unknown>): boolean =>
	FULFILLED_TYPES.has(action.type) ||
	(REJECTED_TYPES.has(action.type) &&
		getRelayError(action.payload).kind === 'api');

// Mutations only: a failed query shows this copy inline, in its ErrorState.
export const fetchErrorToastMiddleware: Middleware = () => {
	// Dismissed once, not on every answer: each dismiss renders the Toaster again.
	let isNetworkToastShown = false;

	return (next) => (action: unknown) => {
		if (!isRecord(action)) return next(action);

		if (
			action.type === MUTATION_REJECTED_TYPE &&
			getRelayError(action.payload).kind === 'network'
		) {
			toast.error(NETWORK_ERROR_MESSAGE, { id: NETWORK_TOAST_ID });
			isNetworkToastShown = true;
		} else if (isNetworkToastShown && isRelayAnswer(action)) {
			toast.dismiss(NETWORK_TOAST_ID);
			isNetworkToastShown = false;
		}
		return next(action);
	};
};

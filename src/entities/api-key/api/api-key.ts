import {
	api,
	getRelayError,
	isOutcomeUnknown,
	LIST_TAG_ID,
	type RelayQueryError,
} from '@/shared/api';
import { API_ERROR_CODES, API_ROUTES, HTTP_METHODS } from '@/shared/config';
import { compactParams } from '@/shared/lib';
import type { Page } from '@/shared/types';

import type { ApiKey } from '../model/api-key';
import type {
	CreateApiKeyRequest,
	CreateApiKeyResponse,
	CreatedApiKey,
} from '../model/create-api-key';
import type {
	AdminApiKey,
	GetAdminApiKeysParams,
	GetAdminApiKeysResponse,
} from '../model/get-admin-api-keys';
import type { GetApiKeysResponse } from '../model/get-api-keys';
import type {
	RevokeAdminApiKeysRequest,
	RevokeAdminApiKeysResponse,
	RevokeAdminApiKeysResult,
} from '../model/revoke-admin-api-keys';
import type {
	RevokeApiKeyArgs,
	RevokeApiKeyResponse,
} from '../model/revoke-api-key';

export type GetAdminApiKeysArgs = Omit<GetAdminApiKeysParams, 'cursor'>;

const ADMIN_LIST_TAG = { type: 'ApiKey', id: 'ADMIN_LIST' } as const;
const LIST_TAG = { type: 'ApiKey', id: LIST_TAG_ID } as const;
// The plan's usage counts active keys.
const BILLING_TAG = 'Billing' as const;

// A revoke whose answer was lost may still have happened: its keys must not stay shown as active.
const mayHaveRevoked = (
	result: RevokeAdminApiKeysResult | undefined,
	error: RelayQueryError | undefined,
): boolean =>
	result !== undefined || (error !== undefined && isOutcomeUnknown(error));

// A refused create shows our count or our plan limit was stale (a key made elsewhere, a plan change).
const refusedAsFull = (error: RelayQueryError | undefined): boolean =>
	error !== undefined &&
	getRelayError(error).code === API_ERROR_CODES.TOO_MANY_API_KEYS;

// Their dialogs can't be closed while they run, so a request that hangs must end on its own.
const UNCLOSABLE_DIALOG_TIMEOUT_MS = 30_000;

export const apiKeyApi = api.injectEndpoints({
	endpoints: (build) => ({
		getApiKeys: build.query<ApiKey[], void>({
			query: () => ({
				url: API_ROUTES.API_KEYS.LIST,
				method: HTTP_METHODS.GET,
			}),
			transformResponse: (response: GetApiKeysResponse) => response.data,
			providesTags: (result) => [
				...(result ?? []).map(({ id }) => ({ type: 'ApiKey' as const, id })),
				LIST_TAG,
			],
		}),
		createApiKey: build.mutation<CreatedApiKey, CreateApiKeyRequest>({
			query: (body) => ({
				url: API_ROUTES.API_KEYS.CREATE,
				method: HTTP_METHODS.POST,
				body,
				timeout: UNCLOSABLE_DIALOG_TIMEOUT_MS,
			}),
			transformResponse: (response: CreateApiKeyResponse) => response.data,
			// A refetch, not an upsert of this answer: the answer holds the secret. A lost answer may
			// still have made a key, which the list must then show.
			invalidatesTags: (result, error) =>
				result !== undefined ||
				(error !== undefined && isOutcomeUnknown(error)) ||
				refusedAsFull(error)
					? [LIST_TAG, BILLING_TAG]
					: [],
		}),
		revokeApiKey: build.mutation<ApiKey, RevokeApiKeyArgs>({
			query: ({ id }) => ({
				url: API_ROUTES.API_KEYS.REVOKE(id),
				method: HTTP_METHODS.POST,
			}),
			transformResponse: (response: RevokeApiKeyResponse) => response.data,
			invalidatesTags: (result, _error, { id }) =>
				result ? [{ type: 'ApiKey', id }, BILLING_TAG] : [],
		}),
		getAdminApiKeys: build.infiniteQuery<
			Page<AdminApiKey>,
			GetAdminApiKeysArgs,
			string | null
		>({
			infiniteQueryOptions: {
				initialPageParam: null,
				getNextPageParam: (lastPage) => lastPage.nextCursor,
			},
			query: ({ queryArg, pageParam }) => ({
				url: API_ROUTES.ADMIN.API_KEYS.LIST,
				method: HTTP_METHODS.GET,
				// compactParams drops the first page's null cursor, which fetchBaseQuery would send as `cursor=null`.
				params: compactParams({ ...queryArg, cursor: pageParam }),
			}),
			transformResponse: (response: GetAdminApiKeysResponse) => response.data,
			providesTags: [ADMIN_LIST_TAG],
		}),
		revokeAdminApiKeys: build.mutation<
			RevokeAdminApiKeysResult,
			RevokeAdminApiKeysRequest
		>({
			query: (body) => ({
				url: API_ROUTES.ADMIN.API_KEYS.REVOKE,
				method: HTTP_METHODS.POST,
				// Sent as given, never through compactParams: dropping an empty email would widen the revoke to every account.
				body,
				timeout: UNCLOSABLE_DIALOG_TIMEOUT_MS,
			}),
			transformResponse: (response: RevokeAdminApiKeysResponse) =>
				response.data,
			// The viewer's own keys are among every account's, so their list refetches too.
			invalidatesTags: (result, error, { dryRun }) =>
				!dryRun && mayHaveRevoked(result, error)
					? [ADMIN_LIST_TAG, LIST_TAG, BILLING_TAG]
					: [],
		}),
		// plop:endpoint
	}),
});

export const { useGetApiKeysQuery } = apiKeyApi;
export const { useRevokeApiKeyMutation } = apiKeyApi;
export const { useGetAdminApiKeysInfiniteQuery } = apiKeyApi;
export const { useRevokeAdminApiKeysMutation } = apiKeyApi;
// plop:hook

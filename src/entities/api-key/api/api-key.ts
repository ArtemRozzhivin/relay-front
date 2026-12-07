import { api } from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';

import type { ApiKey } from '../model/api-key';
import type {
	CreateApiKeyRequest,
	CreateApiKeyResponse,
	CreatedApiKey,
} from '../model/create-api-key';
import type { GetApiKeysResponse } from '../model/get-api-keys';
import type {
	RevokeApiKeyArgs,
	RevokeApiKeyResponse,
} from '../model/revoke-api-key';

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
				{ type: 'ApiKey' as const, id: 'LIST' },
			],
		}),
		createApiKey: build.mutation<CreatedApiKey, CreateApiKeyRequest>({
			query: (body) => ({
				url: API_ROUTES.API_KEYS.CREATE,
				method: HTTP_METHODS.POST,
				body,
			}),
			transformResponse: (response: CreateApiKeyResponse) => response.data,
			// A refetch, not an upsert of this answer: the answer holds the secret.
			invalidatesTags: (result) =>
				result ? [{ type: 'ApiKey', id: 'LIST' }] : [],
		}),
		revokeApiKey: build.mutation<ApiKey, RevokeApiKeyArgs>({
			query: ({ id }) => ({
				url: API_ROUTES.API_KEYS.REVOKE(id),
				method: HTTP_METHODS.POST,
			}),
			transformResponse: (response: RevokeApiKeyResponse) => response.data,
			invalidatesTags: (result, _error, { id }) =>
				result ? [{ type: 'ApiKey', id }] : [],
		}),
		// plop:endpoint
	}),
});

export const { useGetApiKeysQuery } = apiKeyApi;
export const { useRevokeApiKeyMutation } = apiKeyApi;
// plop:hook

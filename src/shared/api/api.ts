import { createApi } from '@reduxjs/toolkit/query/react';

import { baseQuery } from './base-query';

/**
 * The cache tag types (X-CACHE-01). A single item is `{ type, id }`, a list
 * `{ type, id: 'LIST' }`; which endpoint provides or invalidates which tag is
 * the tag contract in `docs/specs/realtime.md`.
 */
export const API_TAG_TYPES = ['Job', 'Pipeline', 'Product', 'ApiKey'] as const;

export type ApiTagType = (typeof API_TAG_TYPES)[number];

/**
 * The single RTK Query client for the Relay API (X-DATA-03). Every entity
 * extends it with `api.injectEndpoints`; never create a second one. Requests
 * go through `baseQuery` (Bearer, header capture, and from F1.7 the re-auth).
 */
export const api = createApi({
	reducerPath: 'api',
	baseQuery,
	tagTypes: API_TAG_TYPES,
	endpoints: () => ({}),
});

export default api;

import { createApi } from '@reduxjs/toolkit/query/react';

import { baseQuery } from './base-query';

export const API_TAG_TYPES = [
	'Job',
	'Pipeline',
	'Product',
	'ApiKey',
	'Billing',
] as const;

export type ApiTagType = (typeof API_TAG_TYPES)[number];

// A list's tag id; lists carry no per-item tags, and the realtime batcher sizes their window by it.
export const LIST_TAG_ID = 'LIST';

export const api = createApi({
	reducerPath: 'api',
	baseQuery,
	tagTypes: API_TAG_TYPES,
	endpoints: () => ({}),
});

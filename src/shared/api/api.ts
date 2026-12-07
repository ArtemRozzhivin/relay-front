import { createApi } from '@reduxjs/toolkit/query/react';

import { baseQuery } from './base-query';

export const API_TAG_TYPES = ['Job', 'Pipeline', 'Product', 'ApiKey'] as const;

export type ApiTagType = (typeof API_TAG_TYPES)[number];

export const api = createApi({
	reducerPath: 'api',
	baseQuery,
	tagTypes: API_TAG_TYPES,
	endpoints: () => ({}),
});

export default api;

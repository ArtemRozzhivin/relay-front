import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';

export const FETCH_QUERY_ERROR_STATUS = {
	FETCH_ERROR: 'FETCH_ERROR',
	TIMEOUT_ERROR: 'TIMEOUT_ERROR',
	PARSING_ERROR: 'PARSING_ERROR',
	CUSTOM_ERROR: 'CUSTOM_ERROR',
} as const satisfies Record<string, FetchBaseQueryError['status']>;

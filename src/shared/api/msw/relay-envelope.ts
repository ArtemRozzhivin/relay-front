import { HttpResponse } from 'msw';

import { getPublicApiBaseUrl } from '@/shared/config';
import type {
	ApiErrorResponse,
	ApiSuccessResponse,
	Page,
	PageWithTotal,
} from '@/shared/types';

export const apiUrl = getPublicApiBaseUrl();

function readTestAppUrl(): string {
	const url = process.env.TEST_APP_URL;
	if (!url) {
		throw new Error(
			'TEST_APP_URL is unset: run the tests with vitest.config.mts',
		);
	}
	return url;
}

export const appUrl = readTestAppUrl();

export const sessionUrl = appUrl;

export const TEST_REQUEST_ID = '9b1d2c3e-4f50-4a6b-8c7d-0e1f2a3b4c5d';

export type OkInit = {
	status?: number;
	headers?: Record<string, string>;
	requestId?: string;
};

export type FailInit = {
	details?: string[];
	headers?: Record<string, string>;
	requestId?: string | null;
};

function withRequestId(
	requestId: string | null,
	headers: Record<string, string> = {},
): Record<string, string> {
	return requestId === null
		? headers
		: { 'X-Request-Id': requestId, ...headers };
}

export function ok<TData>(data: TData, init: OkInit = {}) {
	const requestId = init.requestId ?? TEST_REQUEST_ID;
	const body: ApiSuccessResponse<TData> = { success: true, data, requestId };

	return HttpResponse.json(body, {
		status: init.status ?? 200,
		headers: withRequestId(requestId, init.headers),
	});
}

export function fail(
	status: number,
	code: string,
	message: string,
	init: FailInit = {},
) {
	const requestId =
		init.requestId === undefined ? TEST_REQUEST_ID : init.requestId;
	const body: Omit<ApiErrorResponse, 'requestId'> & { requestId?: string } = {
		success: false,
		error:
			init.details === undefined
				? { code, message }
				: { code, message, details: init.details },
	};
	if (requestId !== null) body.requestId = requestId;

	return HttpResponse.json(body, {
		status,
		headers: withRequestId(requestId, init.headers),
	});
}

export function page<TItem>(
	items: TItem[],
	nextCursor: string | null = null,
): Page<TItem> {
	return { items, nextCursor };
}

// Relay counts every match on every page, so only a lone page may default total to its length.
export function pageWithTotal<TItem>(items: TItem[]): PageWithTotal<TItem>;
export function pageWithTotal<TItem>(
	items: TItem[],
	nextCursor: string | null,
	total: number,
): PageWithTotal<TItem>;
export function pageWithTotal<TItem>(
	items: TItem[],
	nextCursor: string | null = null,
	total: number = items.length,
): PageWithTotal<TItem> {
	return { items, nextCursor, total };
}

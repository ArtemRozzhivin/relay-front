import { HttpResponse } from 'msw';

import { getPublicApiBaseUrl } from '@/shared/config';
import type {
	ApiErrorResponse,
	ApiSuccessResponse,
	Page,
} from '@/shared/types';

/**
 * The Relay API's base URL in tests: `NEXT_PUBLIC_API_URL`, which Vitest sets
 * in `test.env` (`vitest.config.mts`). Build every handler's URL from it and a
 * route of `API_ROUTES`, e.g. `${apiUrl}${API_ROUTES.JOBS.LIST}` (T0-14), never
 * from a hard-coded host.
 */
export const apiUrl = getPublicApiBaseUrl();

/**
 * This app's origin in tests: the jsdom URL in `vitest.config.mts`
 * (`environmentOptions.jsdom.url`). Node-environment tests stub `location`
 * with it, so a relative `fetch('/api/session/…')` resolves here, as in a
 * browser.
 */
export const appUrl = 'http://localhost:3001';

/**
 * Where the session route handlers (`SESSION_ROUTES`) answer: this app's
 * origin, not the API's. Mock them at `${sessionUrl}${SESSION_ROUTES.REFRESH}`.
 */
export const sessionUrl = appUrl;

/**
 * The `requestId` every envelope carries unless the test passes its own, and
 * the `X-Request-Id` header beside it (the API sends both, equal). A fixed
 * value, so a test can assert the "Reference: …" line without capturing it.
 */
export const TEST_REQUEST_ID = '9b1d2c3e-4f50-4a6b-8c7d-0e1f2a3b4c5d';

/** Options of a success envelope: the status (`200` unless given), extra headers, the `requestId`. */
export type OkInit = {
	/** `200` by default; Relay answers `201` (create key) and `202` (submit, start, re-drive) too. */
	status?: number;
	headers?: Record<string, string>;
	requestId?: string;
};

/** Options of an error envelope. */
export type FailInit = {
	/** `VALIDATION_FAILED`'s `"<field.path>: <message>"` strings; left out of the body when absent. */
	details?: string[];
	/** Extra headers, e.g. `{ 'Retry-After': '30' }`. They win over `X-Request-Id`. */
	headers?: Record<string, string>;
	/**
	 * The body's `requestId`, also sent as `X-Request-Id`. `null` leaves both
	 * out, to test an answer that carries none.
	 */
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

/**
 * Relay's success envelope `{ success: true, data, requestId }` as an MSW
 * response, with `X-Request-Id` set to the same id
 * (`docs/relay/api.md` §1).
 *
 * @param data - The payload: an entity, `page(...)` for a list, `[]` for
 *   `GET /api-keys`.
 * @param init - Status, extra headers and `requestId`; see `OkInit`.
 * @returns A JSON response for an MSW resolver.
 *
 * @example
 * server.use(http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([job()]))));
 */
export function ok<TData>(data: TData, init: OkInit = {}) {
	const requestId = init.requestId ?? TEST_REQUEST_ID;
	const body: ApiSuccessResponse<TData> = { success: true, data, requestId };

	return HttpResponse.json(body, {
		status: init.status ?? 200,
		headers: withRequestId(requestId, init.headers),
	});
}

/**
 * Relay's error envelope `{ success: false, error: { code, message, details? },
 * requestId }` as an MSW response (`docs/relay/api.md` §1, §9).
 *
 * @param status - The HTTP status (`400`, `401`, `404`, `409`, `429`, …).
 * @param code - The API's `error.code`, e.g. `API_ERROR_CODES.JOB_NOT_FOUND`.
 * @param message - The API's `error.message`.
 * @param init - `details`, extra headers (`Retry-After`), `requestId`; see `FailInit`.
 * @returns A JSON response for an MSW resolver.
 *
 * @example
 * fail(429, 'RATE_LIMITED', 'Too many requests', { headers: { 'Retry-After': '30' } });
 */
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

/**
 * One page of a Relay list, `{ items, nextCursor }`: the `data` of the job,
 * dead-letter, product and admin key lists. Wrap it in `ok(...)`.
 *
 * @param items - The page's rows (fixtures).
 * @param nextCursor - The cursor of the next page; `null` (the default) marks
 *   the last page.
 */
export function page<TItem>(
	items: TItem[],
	nextCursor: string | null = null,
): Page<TItem> {
	return { items, nextCursor };
}

import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES, NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { toast } from '@/shared/ui';

import { uploadSlip } from '@/__tests__/fixtures';
import { renderHookWithProviders, signedInState } from '@/__tests__/test-utils';

import { useCreateUploadSlip } from './use-create-upload-slip';

type SentRequest = {
	method: string;
	contentType: string | null;
	idempotencyKey: string | null;
	body: string;
};

function answerSlip(slip = uploadSlip()): SentRequest[] {
	const sent: SentRequest[] = [];
	server.use(
		http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, async ({ request }) => {
			sent.push({
				method: request.method,
				contentType: request.headers.get('Content-Type'),
				idempotencyKey: request.headers.get('Idempotency-Key'),
				body: await request.text(),
			});
			return ok(slip);
		}),
	);
	return sent;
}

function renderCreateSlip(handledCodes?: readonly string[]) {
	return renderHookWithProviders(() => useCreateUploadSlip({ handledCodes }), {
		preloadedState: signedInState(),
	});
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('useCreateUploadSlip', () => {
	it('WHEN a slip is asked for THEN it POSTs /uploads with no body, no Content-Type and no Idempotency-Key', async () => {
		const sent = answerSlip();
		const { result } = renderCreateSlip();

		await act(() => result.current.createUploadSlip());

		expect(sent).toStrictEqual([
			{ method: 'POST', contentType: null, idempotencyKey: null, body: '' },
		]);
	});

	it('WHEN the API answers THEN it returns the slip without the envelope, fields untouched', async () => {
		const slip = uploadSlip();
		answerSlip(slip);
		const { result } = renderCreateSlip();

		const outcome = await act(() => result.current.createUploadSlip());

		expect(outcome).toStrictEqual({ ok: true, data: slip });
	});

	it('WHEN a slip is given THEN the store keeps no copy of it: the signed policy lives only in the caller', async () => {
		const slip = uploadSlip();
		answerSlip(slip);
		const { result, store } = renderCreateSlip();

		await act(() => result.current.createUploadSlip());

		const stored = JSON.stringify(store.getState());
		expect(store.getState().api.mutations).toStrictEqual({});
		expect(stored).not.toContain(slip.fields.Policy);
		expect(stored).not.toContain(slip.fields['X-Amz-Signature']);
	});

	it('WHEN a slip is on its way THEN isLoading is true until it answers', async () => {
		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		server.use(
			http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, async () => {
				await gate;
				return ok(uploadSlip());
			}),
		);
		const { result } = renderCreateSlip();

		let pending!: Promise<unknown>;
		act(() => {
			pending = result.current.createUploadSlip();
		});
		await waitFor(() => expect(result.current.isLoading).toBe(true));
		release();
		await act(() => pending);

		expect(result.current.isLoading).toBe(false);
	});

	it('WHEN asked twice THEN each call spends its own POST: slips are never reused from a cache', async () => {
		const sent = answerSlip();
		const { result } = renderCreateSlip();

		await act(() => result.current.createUploadSlip());
		await act(() => result.current.createUploadSlip());

		expect(sent).toHaveLength(2);
	});

	it('WHEN the daily cap is reached (TOO_MANY_UPLOADS) THEN it returns the error and toasts the cap copy', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () =>
				fail(429, 'TOO_MANY_UPLOADS', 'Too many uploads'),
			),
		);
		const toastError = vi.spyOn(toast, 'error');
		const { result } = renderCreateSlip();

		const outcome = await act(() => result.current.createUploadSlip());

		expect(outcome).toMatchObject({
			ok: false,
			error: {
				status: 429,
				code: 'TOO_MANY_UPLOADS',
				isCap: true,
				retryAfterSeconds: null,
			},
		});
		expect(toastError).toHaveBeenCalledExactlyOnceWith(
			"You've reached today's upload limit (20 in 24 hours).",
		);
	});

	it('WHEN the caller handles the code THEN it returns the error without a toast', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () =>
				fail(429, 'TOO_MANY_UPLOADS', 'Too many uploads'),
			),
		);
		const toastError = vi.spyOn(toast, 'error');
		const { result } = renderCreateSlip(['TOO_MANY_UPLOADS']);

		const outcome = await act(() => result.current.createUploadSlip());

		expect(outcome).toMatchObject({
			ok: false,
			error: { code: 'TOO_MANY_UPLOADS' },
		});
		expect(toastError).not.toHaveBeenCalled();
	});

	it('WHEN the request gets no answer THEN it returns a network error and only the shared network toast shows', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () =>
				HttpResponse.error(),
			),
		);
		const toastError = vi.spyOn(toast, 'error');
		const { result } = renderCreateSlip();

		const outcome = await act(() => result.current.createUploadSlip());

		expect(outcome).toMatchObject({ ok: false, error: { kind: 'network' } });
		expect(toastError).toHaveBeenCalledExactlyOnceWith(NETWORK_ERROR_MESSAGE, {
			id: 'relay-network-error',
		});
	});
});

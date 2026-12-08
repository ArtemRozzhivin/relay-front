import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setAccessToken } from '@/shared/api';
import { server } from '@/shared/api/msw';

import { uploadSlip } from '@/__tests__/fixtures';
import { installNodeFormData } from '@/__tests__/test-utils';

import {
	toUploadPercent,
	uploadToPresignedPost,
} from './upload-to-presigned-post';

const BUCKET_URL = 'https://bucket.test/';

const slip = () => uploadSlip({ url: BUCKET_URL });

const csv = () =>
	new File(['sku,name,price,currency\nA-1,Mug,9.50,EUR\n'], 'products.csv', {
		type: 'text/csv',
	});

const s3Error = (status: number, code: string, message: string) =>
	new HttpResponse(
		`<?xml version="1.0" encoding="UTF-8"?>\n<Error><Code>${code}</Code><Message>${message}</Message><RequestId>4442587FB7D0A2F9</RequestId></Error>`,
		{ status, headers: { 'Content-Type': 'application/xml' } },
	);

beforeEach(async () => {
	// jsdom's FormData reaches MSW as the text "[object FormData]"; Node's arrives as a multipart body.
	await installNodeFormData();
});

describe('uploadToPresignedPost', () => {
	describe('WHEN S3 stores the file', () => {
		it("WHEN S3 answers 204 THEN it succeeds, having sent every slip field first, in the slip's order, and the file last", async () => {
			const answer = slip();
			const file = csv();
			let form: FormData | undefined;
			server.use(
				http.post(BUCKET_URL, async ({ request }) => {
					form = await request.formData();
					return new HttpResponse(null, { status: 204 });
				}),
			);

			const result = await uploadToPresignedPost(answer, file);

			expect(result).toStrictEqual({ ok: true });
			expect([...(form?.keys() ?? [])]).toStrictEqual([
				...Object.keys(answer.fields),
				'file',
			]);
			for (const [name, value] of Object.entries(answer.fields)) {
				expect(form?.get(name)).toBe(value);
			}
			const sent = form?.get('file');
			expect(sent).toBeInstanceOf(Blob);
			expect(await (sent as Blob).text()).toBe(await file.text());
		});

		it('WHEN a session token is held THEN the upload still carries no Authorization, cookie or extra header, and a multipart body', async () => {
			setAccessToken('header.payload.signature');
			let headers: Headers | undefined;
			let credentials: RequestCredentials | undefined;
			server.use(
				http.post(BUCKET_URL, ({ request }) => {
					headers = request.headers;
					credentials = request.credentials;
					return new HttpResponse(null, { status: 204 });
				}),
			);

			await uploadToPresignedPost(slip(), csv());

			expect(headers?.get('authorization')).toBeNull();
			expect(headers?.get('idempotency-key')).toBeNull();
			expect(headers?.get('content-type')).toMatch(
				/^multipart\/form-data; boundary=/,
			);
			expect([...(headers?.keys() ?? [])]).toStrictEqual(['content-type']);
			expect(credentials).not.toBe('include');
		});

		it('WHEN progress is asked for THEN it reports the percent sent, up to 100', async () => {
			server.use(
				http.post(BUCKET_URL, () => new HttpResponse(null, { status: 204 })),
			);
			const onProgress = vi.fn();

			await uploadToPresignedPost(slip(), csv(), { onProgress });

			expect(onProgress).toHaveBeenLastCalledWith(100);
		});
	});

	describe('WHEN S3 refuses the file', () => {
		it('WHEN S3 answers 403 AccessDenied THEN the slip is reported expired', async () => {
			server.use(
				http.post(BUCKET_URL, () =>
					s3Error(
						403,
						'AccessDenied',
						'Invalid according to Policy: Policy expired.',
					),
				),
			);

			const result = await uploadToPresignedPost(slip(), csv());

			expect(result).toStrictEqual({ ok: false, failure: { kind: 'expired' } });
		});

		it('WHEN S3 answers 400 EntityTooLarge THEN the file is reported too large', async () => {
			server.use(
				http.post(BUCKET_URL, () =>
					s3Error(
						400,
						'EntityTooLarge',
						'Your proposed upload exceeds the maximum allowed size',
					),
				),
			);

			const result = await uploadToPresignedPost(slip(), csv());

			expect(result).toStrictEqual({
				ok: false,
				failure: { kind: 'too-large' },
			});
		});

		it('WHEN S3 answers another code THEN it is refused with that status and code', async () => {
			server.use(
				http.post(BUCKET_URL, () =>
					s3Error(
						403,
						'SignatureDoesNotMatch',
						'The request signature we calculated does not match the signature you provided.',
					),
				),
			);

			const result = await uploadToPresignedPost(slip(), csv());

			expect(result).toStrictEqual({
				ok: false,
				failure: {
					kind: 'refused',
					status: 403,
					code: 'SignatureDoesNotMatch',
				},
			});
		});

		it('WHEN the code names an Object member THEN it is a plain refusal, not a known one', async () => {
			server.use(http.post(BUCKET_URL, () => s3Error(400, 'constructor', 'x')));

			const result = await uploadToPresignedPost(slip(), csv());

			expect(result).toStrictEqual({
				ok: false,
				failure: { kind: 'refused', status: 400, code: 'constructor' },
			});
		});

		it("WHEN the answer's code isn't a plain word THEN the code is null and none of S3's text or the slip's fields reach the result", async () => {
			const answer = slip();
			server.use(
				http.post(
					BUCKET_URL,
					() =>
						new HttpResponse(
							`<Error><Code><img src=x onerror=alert(1)></Code><Message>${answer.fields.Policy} ${answer.fields['X-Amz-Signature']}</Message></Error>`,
							{ status: 400 },
						),
				),
			);

			const result = await uploadToPresignedPost(answer, csv());

			expect(result).toStrictEqual({
				ok: false,
				failure: { kind: 'refused', status: 400, code: null },
			});
		});

		it('WHEN S3 answers a non-204 success THEN it is not taken as stored', async () => {
			server.use(
				http.post(
					BUCKET_URL,
					() => new HttpResponse('<html></html>', { status: 200 }),
				),
			);

			const result = await uploadToPresignedPost(slip(), csv());

			expect(result).toStrictEqual({
				ok: false,
				failure: { kind: 'refused', status: 200, code: null },
			});
		});
	});

	describe('WHEN the upload never gets an answer', () => {
		it('WHEN the connection fails, as a bucket CORS refusal does THEN it reports a network failure', async () => {
			server.use(http.post(BUCKET_URL, () => HttpResponse.error()));

			const result = await uploadToPresignedPost(slip(), csv());

			expect(result).toStrictEqual({ ok: false, failure: { kind: 'network' } });
		});

		it('WHEN the signal is already aborted THEN it reports aborted and sends nothing', async () => {
			const sent = vi.fn(() => new HttpResponse(null, { status: 204 }));
			server.use(http.post(BUCKET_URL, sent));
			const controller = new AbortController();
			controller.abort();

			const result = await uploadToPresignedPost(slip(), csv(), {
				signal: controller.signal,
			});

			expect(result).toStrictEqual({ ok: false, failure: { kind: 'aborted' } });
			expect(sent).not.toHaveBeenCalled();
		});

		it('WHEN the signal aborts mid-upload THEN it reports aborted at once, though S3 answers 204 afterwards', async () => {
			let answer: () => void = () => {};
			const answered = new Promise<void>((resolve) => {
				answer = resolve;
			});
			const received = vi.fn();
			server.use(
				http.post(BUCKET_URL, async () => {
					received();
					await answered;
					return new HttpResponse(null, { status: 204 });
				}),
			);
			const controller = new AbortController();

			const upload = uploadToPresignedPost(slip(), csv(), {
				signal: controller.signal,
			});
			await vi.waitFor(() => expect(received).toHaveBeenCalled());
			controller.abort();
			const result = await upload;
			answer();

			expect(result).toStrictEqual({ ok: false, failure: { kind: 'aborted' } });
		});
	});
});

describe('toUploadPercent', () => {
	it.each([
		[{ lengthComputable: false, loaded: 50, total: 100 }, null],
		[{ lengthComputable: true, loaded: 0, total: 0 }, null],
		[{ lengthComputable: true, loaded: 0, total: 2048 }, 0],
		[{ lengthComputable: true, loaded: 1024, total: 2048 }, 50],
		[{ lengthComputable: true, loaded: 999, total: 1000 }, 99],
		[{ lengthComputable: true, loaded: 1000, total: 1000 }, 100],
		[{ lengthComputable: true, loaded: 1200, total: 1000 }, 100],
	])(
		'WHEN the progress event is %o THEN the percent is %s',
		(event, percent) => {
			expect(toUploadPercent(event)).toBe(percent);
		},
	);
});

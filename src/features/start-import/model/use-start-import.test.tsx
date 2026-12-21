import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { UploadSlip } from '@/entities/upload';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';
import { toast } from '@/shared/ui';

import {
	startedPipeline,
	submittedJob,
	uploadSlip,
} from '@/__tests__/fixtures';
import {
	installNodeFormData,
	renderHookWithProviders,
	signedInState,
} from '@/__tests__/test-utils';

import { useStartImport } from './use-start-import';

const router = vi.hoisted(() => ({
	push: vi.fn<(href: string) => void>(),
	replace: vi.fn<(href: string) => void>(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));

const BUCKET_URL = 'https://bucket.test/';

const UUID =
	/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const CSV = 'sku,name,price,currency\nA-1,Mug,9.50,EUR\nA-2,Cup,4.00,EUR\n';

type Answer = () => Response | Promise<Response>;

type Call = {
	to: 'slip' | 'bucket' | 'pipelines' | 'jobs';
	idempotencyKey?: string | null;
	body?: unknown;
};

type Script = Partial<Record<Call['to'], Answer[]>>;

const csvFile = (text = CSV, name = 'products.csv', lastModified?: number) =>
	new File([text], name, { type: 'text/csv', lastModified });

const noContent: Answer = () => new HttpResponse(null, { status: 204 });

const s3Error =
	(status: number, code: string): Answer =>
	() =>
		new HttpResponse(
			`<?xml version="1.0" encoding="UTF-8"?>\n<Error><Code>${code}</Code><Message>Policy expired.</Message></Error>`,
			{ status, headers: { 'Content-Type': 'application/xml' } },
		);

function hold(answer: Answer): { answer: Answer; release: () => void } {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => {
		release = resolve;
	});
	return {
		answer: async () => {
			await gate;
			return answer();
		},
		release,
	};
}

let clockMs = 0;

// The flow times a slip with performance.now(); each test moves this clock by hand.
function freezeClock() {
	clockMs = 0;
	vi.spyOn(performance, 'now').mockImplementation(() => clockMs);
}

function answerFlow(script: Script = {}, { slipTakesMs = 0 } = {}) {
	const calls: Call[] = [];
	const slips: UploadSlip[] = [];
	const pipeline = startedPipeline();
	const job = submittedJob({ type: 'import.csv' });
	const count = (to: Call['to']) => calls.filter((c) => c.to === to).length;
	const scripted = (to: Call['to']) => script[to]?.[count(to) - 1];

	server.use(
		http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () => {
			calls.push({ to: 'slip' });
			const answer = scripted('slip');
			if (answer) return answer();
			clockMs += slipTakesMs;
			const slip = uploadSlip({ url: BUCKET_URL });
			slips.push(slip);
			return ok(slip);
		}),
		http.post(BUCKET_URL, () => {
			calls.push({ to: 'bucket' });
			return (scripted('bucket') ?? noContent)();
		}),
		http.post(
			`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`,
			async ({ request }) => {
				calls.push({
					to: 'pipelines',
					idempotencyKey: request.headers.get('Idempotency-Key'),
					body: await request.json(),
				});
				const answer = scripted('pipelines');
				return answer ? answer() : ok(pipeline, { status: 202 });
			},
		),
		http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, async ({ request }) => {
			calls.push({
				to: 'jobs',
				idempotencyKey: request.headers.get('Idempotency-Key'),
				body: await request.json(),
			});
			const answer = scripted('jobs');
			return answer ? answer() : ok(job, { status: 202 });
		}),
	);

	const steps = () => calls.map((call) => call.to);
	const submits = () =>
		calls.filter((call) => call.to === 'pipelines' || call.to === 'jobs');

	return { calls, slips, pipeline, job, steps, submits };
}

function renderFlow() {
	return renderHookWithProviders(() => useStartImport(), {
		preloadedState: signedInState(),
	});
}

type Flow = ReturnType<typeof renderFlow>['result'];

async function pick(result: Flow, file: File = csvFile()) {
	await act(() => result.current.chooseFiles([file]));
	expect(result.current.state.status).toBe('checked');
}

beforeEach(async () => {
	// The check reads the file with arrayBuffer(), which jsdom's Blob lacks.
	await installNodeFormData();
	router.push.mockReset();
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('useStartImport', () => {
	describe('WHEN a file is chosen', () => {
		it('WHEN the file passes the check THEN it is checked, with its preview, and nothing is sent', async () => {
			const { result } = renderFlow();
			const file = csvFile();

			await act(() => result.current.chooseFiles([file]));

			expect(result.current.state).toMatchObject({
				status: 'checked',
				file,
				csv: {
					header: { cells: ['sku', 'name', 'price', 'currency'] },
					rows: [
						['A-1', 'Mug', '9.50', 'EUR'],
						['A-2', 'Cup', '4.00', 'EUR'],
					],
				},
			});
			expect(result.current.canStart).toBe(true);
		});

		it('WHEN the check refuses the file THEN it stays idle with the problem, no slip is asked for, and Start is off', async () => {
			const { result } = renderFlow();

			await act(() =>
				result.current.chooseFiles([csvFile(CSV, 'products.xlsx')]),
			);
			await act(() => result.current.start('pipeline'));

			expect(result.current.state).toStrictEqual({
				status: 'idle',
				problem: { kind: 'not-csv' },
			});
			expect(result.current.fileProblem).toBe(
				'Choose a CSV file: its name must end in .csv.',
			);
			expect(result.current.canStart).toBe(false);
		});

		it('WHEN a cell holds a quote the API refuses THEN no slip is spent and the problem names its line', async () => {
			const flow = answerFlow();
			const { result } = renderFlow();

			await act(() =>
				result.current.chooseFiles([
					csvFile('sku,name,price,currency\nA-1,12" Pizza pan,9.50,EUR\n'),
				]),
			);
			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual([]);
			expect(result.current.fileProblem).toBe(
				'Line 2 has a " that Relay can\'t read, in the name column. Put the whole cell in double quotes and write each " inside it twice, as in "12"" Pizza pan".',
			);
			expect(result.current.canStart).toBe(false);
		});

		it('WHEN several files are dropped THEN none is taken', async () => {
			const { result } = renderFlow();

			await act(() => result.current.chooseFiles([csvFile(), csvFile()]));

			expect(result.current.fileProblem).toBe('Drop one file at a time.');
			expect(result.current.canStart).toBe(false);
		});

		it('WHEN a second file is chosen while the first is still being read THEN only the second one’s check counts', async () => {
			let openRead!: () => void;
			const gate = new Promise<void>((resolve) => {
				openRead = resolve;
			});
			const slow = csvFile(CSV, 'slow.csv');
			const read = slow.slice.bind(slow);
			Object.defineProperty(slow, 'slice', {
				value: (...args: Parameters<Blob['slice']>) => {
					const part = read(...args);
					return {
						arrayBuffer: async () => {
							await gate;
							return part.arrayBuffer();
						},
					};
				},
			});
			const fast = csvFile(CSV, 'fast.csv');
			const { result } = renderFlow();

			let first!: Promise<void>;
			act(() => {
				first = result.current.chooseFiles([slow]);
			});
			await act(() => result.current.chooseFiles([fast]));
			openRead();
			await act(() => first);

			expect(result.current.state).toMatchObject({
				status: 'checked',
				file: fast,
			});
		});
	});

	describe('WHEN Start is clicked', () => {
		it('WHEN everything answers THEN it asks for a slip, uploads, then starts the pipeline with the slip’s key and a fresh UUID key, and opens it', async () => {
			const flow = answerFlow();
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual(['slip', 'bucket', 'pipelines']);
			expect(flow.calls[2]).toMatchObject({
				body: { key: flow.slips[0].key },
				idempotencyKey: expect.stringMatching(UUID),
			});
			expect(result.current.state).toMatchObject({
				status: 'done',
				href: ROUTING_PATH.PIPELINE_DETAILS(flow.pipeline.id),
			});
			expect(router.push).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.PIPELINE_DETAILS(flow.pipeline.id),
			);
		});

		it('WHEN Import only is chosen THEN it submits an import.csv job with the slip’s key and opens the job', async () => {
			const flow = answerFlow();
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('import-only'));

			expect(flow.steps()).toStrictEqual(['slip', 'bucket', 'jobs']);
			expect(flow.calls[2]).toMatchObject({
				body: { type: 'import.csv', payload: { key: flow.slips[0].key } },
				idempotencyKey: expect.stringMatching(UUID),
			});
			expect(router.push).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.JOB_DETAILS(flow.job.id),
			);
		});

		it('WHEN Start is clicked twice at once THEN one slip, one upload and one submit go out', async () => {
			const flow = answerFlow();
			const { result } = renderFlow();
			await pick(result);

			const { start } = result.current;
			await act(() => Promise.all([start('pipeline'), start('pipeline')]));

			expect(flow.steps()).toStrictEqual(['slip', 'bucket', 'pipelines']);
		});

		it('WHEN the file was saved over, moved or deleted after its check THEN no slip is asked for and it asks for the file again', async () => {
			const flow = answerFlow();
			const { result } = renderFlow();
			const file = csvFile();
			await pick(result, file);
			Object.defineProperty(file, 'slice', {
				value: () => ({
					arrayBuffer: () =>
						Promise.reject(new DOMException('Changed', 'NotReadableError')),
				}),
			});

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual([]);
			expect(result.current.state).toStrictEqual({
				status: 'idle',
				problem: { kind: 'unreadable' },
			});
			expect(result.current.fileProblem).toBe(
				"This file couldn't be read. Choose it again.",
			);
			expect(result.current.isBusy).toBe(false);
		});

		it('WHEN the flow is busy THEN Start is off, a second start sends nothing, and leaving the page asks first', async () => {
			const upload = hold(noContent);
			const flow = answerFlow({ bucket: [upload.answer] });
			const { result } = renderFlow();
			await pick(result);

			let running!: Promise<void>;
			act(() => {
				running = result.current.start('pipeline');
			});
			await waitFor(() =>
				expect(result.current.state.status).toBe('uploading'),
			);
			expect(result.current.isBusy).toBe(true);
			expect(result.current.canStart).toBe(false);
			await act(() => result.current.start('import-only'));
			const leaving = new Event('beforeunload', { cancelable: true });
			window.dispatchEvent(leaving);

			upload.release();
			await act(() => running);
			const leavingAfter = new Event('beforeunload', { cancelable: true });
			window.dispatchEvent(leavingAfter);

			expect(leaving.defaultPrevented).toBe(true);
			expect(leavingAfter.defaultPrevented).toBe(false);
			expect(flow.steps()).toStrictEqual(['slip', 'bucket', 'pipelines']);
		});

		it('WHEN another file is chosen during the upload THEN it is ignored and the first upload is the one submitted', async () => {
			const upload = hold(noContent);
			const flow = answerFlow({ bucket: [upload.answer] });
			const { result } = renderFlow();
			const first = csvFile(CSV, 'first.csv');
			await pick(result, first);

			let running!: Promise<void>;
			act(() => {
				running = result.current.start('pipeline');
			});
			await waitFor(() =>
				expect(result.current.state.status).toBe('uploading'),
			);
			await act(() => result.current.chooseFiles([csvFile(CSV, 'second.csv')]));
			expect(result.current.state).toMatchObject({
				status: 'uploading',
				file: first,
			});
			upload.release();
			await act(() => running);

			expect(flow.steps()).toStrictEqual(['slip', 'bucket', 'pipelines']);
			expect(flow.calls[2].body).toStrictEqual({ key: flow.slips[0].key });
			expect(result.current.state).toMatchObject({
				status: 'done',
				file: first,
			});
		});
	});

	describe('WHEN the slip is refused', () => {
		it('WHEN the daily cap is reached (TOO_MANY_UPLOADS) THEN it stops before any upload, says so inline and toasts nothing', async () => {
			const toastError = vi.spyOn(toast, 'error');
			const flow = answerFlow({
				slip: [() => fail(429, 'TOO_MANY_UPLOADS', 'Too many uploads')],
			});
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual(['slip']);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'slip',
				error: { code: 'TOO_MANY_UPLOADS' },
				canRetrySubmit: false,
			});
			expect(result.current.failure).toBe(
				"You've reached today's upload limit (20 in 24 hours).",
			);
			expect(toastError).not.toHaveBeenCalled();
		});

		it('WHEN the slip is rate limited THEN it shows the wait, and Start sends nothing until it ends', async () => {
			const flow = answerFlow({
				slip: [
					() =>
						fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
							headers: { 'Retry-After': '30' },
						}),
				],
			});
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));
			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual(['slip']);
			expect(result.current.failure).toBe(
				'Too many requests — try again in 30 s.',
			);
			expect(result.current.canStart).toBe(false);
		});

		it('WHEN another file is chosen during the wait THEN the wait still shows while Start stays off', async () => {
			answerFlow({
				slip: [
					() =>
						fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
							headers: { 'Retry-After': '30' },
						}),
				],
			});
			const { result } = renderFlow();
			await pick(result);
			await act(() => result.current.start('pipeline'));

			await pick(result, csvFile(CSV, 'other.csv'));

			expect(result.current.failure).toBe(
				'Too many requests — try again in 30 s.',
			);
			expect(result.current.isWaiting).toBe(true);
			expect(result.current.canStart).toBe(false);
		});

		it('WHEN the file is larger than the slip’s maxBytes THEN nothing is uploaded and it says the file is too large', async () => {
			const flow = answerFlow({
				slip: [() => ok(uploadSlip({ url: BUCKET_URL, maxBytes: 10 }))],
			});
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual(['slip']);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'upload',
				error: { kind: 'too-large' },
			});
			expect(result.current.failure).toBe(
				'This file is larger than 50 MB, the most Relay accepts.',
			);
		});
	});

	describe('WHEN S3 answers the upload', () => {
		it('WHEN a slip that took 55 s to arrive is refused (AccessDenied) THEN it has expired: one new slip and upload follow, the submit uses the new key, and the user is told', async () => {
			freezeClock();
			const flow = answerFlow(
				{ bucket: [s3Error(403, 'AccessDenied')] },
				{ slipTakesMs: 55_000 },
			);
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual([
				'slip',
				'bucket',
				'slip',
				'bucket',
				'pipelines',
			]);
			expect(flow.calls[4].body).toStrictEqual({ key: flow.slips[1].key });
			expect(result.current.state).toMatchObject({
				status: 'done',
				slipRenewed: true,
			});
		});

		it('WHEN the second slip expires too THEN the flow ends without a third slip or a submit', async () => {
			freezeClock();
			const flow = answerFlow(
				{
					bucket: [s3Error(403, 'AccessDenied'), s3Error(403, 'AccessDenied')],
				},
				{ slipTakesMs: 60_000 },
			);
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual(['slip', 'bucket', 'slip', 'bucket']);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'upload',
				error: { kind: 'expired' },
				slipRenewed: true,
			});
		});

		it('WHEN S3 refuses a slip asked for under 55 s before (AccessDenied) THEN it is a refusal, not expiry: no second slip, and the refused copy', async () => {
			freezeClock();
			const flow = answerFlow(
				{ bucket: [s3Error(403, 'AccessDenied')] },
				{ slipTakesMs: 54_999 },
			);
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual(['slip', 'bucket']);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'upload',
				error: { kind: 'refused', status: 403, code: 'AccessDenied' },
				slipRenewed: false,
			});
			expect(result.current.failure).toBe(
				"The file storage refused the upload (AccessDenied). Try again: it uses another of today's 20 uploads.",
			);
		});

		it('WHEN the upload is cancelled THEN it stops, nothing is submitted, the file is kept, and Start runs again with a new slip and key', async () => {
			const abort = vi.spyOn(XMLHttpRequest.prototype, 'abort');
			const upload = hold(noContent);
			const flow = answerFlow({ bucket: [upload.answer] });
			const { result } = renderFlow();
			const file = csvFile();
			await pick(result, file);

			let running!: Promise<void>;
			act(() => {
				running = result.current.start('import-only');
			});
			await waitFor(() =>
				expect(result.current.state.status).toBe('uploading'),
			);
			act(() => result.current.cancelUpload());
			await act(() => running);
			upload.release();

			expect(abort).toHaveBeenCalled();
			expect(flow.steps()).toStrictEqual(['slip', 'bucket']);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'upload',
				error: { kind: 'aborted' },
				file,
			});
			expect(result.current.failure).toBe(
				"Upload cancelled: the import wasn't started. Start it again when you're ready: it uses another of today's 20 uploads.",
			);
			expect(result.current.isBusy).toBe(false);
			expect(result.current.canStart).toBe(true);
			await act(() => result.current.start('import-only'));

			expect(flow.steps()).toStrictEqual([
				'slip',
				'bucket',
				'slip',
				'bucket',
				'jobs',
			]);
			expect(flow.calls[4].body).toStrictEqual({
				type: 'import.csv',
				payload: { key: flow.slips[1].key },
			});
			expect(result.current.state.status).toBe('done');
		});

		it('WHEN Cancel is called outside an upload THEN nothing changes', async () => {
			const slip = hold(() => ok(uploadSlip({ url: BUCKET_URL })));
			const flow = answerFlow({ slip: [slip.answer] });
			const { result } = renderFlow();
			await pick(result);

			let running!: Promise<void>;
			act(() => {
				running = result.current.start('pipeline');
			});
			await waitFor(() => expect(flow.steps()).toStrictEqual(['slip']));
			act(() => result.current.cancelUpload());
			slip.release();
			await act(() => running);

			expect(flow.steps()).toStrictEqual(['slip', 'bucket', 'pipelines']);
			expect(result.current.state.status).toBe('done');
		});

		it('WHEN the upload gets no answer THEN nothing is submitted', async () => {
			const flow = answerFlow({ bucket: [() => HttpResponse.error()] });
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));

			expect(flow.steps()).toStrictEqual(['slip', 'bucket']);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'upload',
				error: { kind: 'network' },
				canRetrySubmit: false,
			});
			expect(result.current.canStart).toBe(true);
		});
	});

	describe('WHEN the submit fails', () => {
		it('WHEN the submit gets no answer THEN Try again resends the same body and key without a new slip or upload, and only Try again is offered', async () => {
			const flow = answerFlow({ pipelines: [() => HttpResponse.error()] });
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'submit',
				canRetrySubmit: true,
			});
			expect(result.current.failure).toBe(
				"Can't reach Relay. Check your connection.",
			);
			expect(result.current.canStart).toBe(false);
			await act(() => result.current.start('import-only'));
			await act(() => result.current.retrySubmit());

			expect(flow.steps()).toStrictEqual([
				'slip',
				'bucket',
				'pipelines',
				'pipelines',
			]);
			const [first, second] = flow.submits();
			expect(second.idempotencyKey).toBe(first.idempotencyKey);
			expect(second.body).toStrictEqual(first.body);
			expect(router.push).toHaveBeenCalledExactlyOnceWith(
				ROUTING_PATH.PIPELINE_DETAILS(flow.pipeline.id),
			);
		});

		it('WHEN the same file is chosen again after the submit got no answer THEN the resend is kept and only Try again is offered', async () => {
			const flow = answerFlow({ pipelines: [() => HttpResponse.error()] });
			const { result } = renderFlow();
			await pick(result, csvFile(CSV, 'products.csv', 1_700_000_000_000));
			await act(() => result.current.start('pipeline'));

			await act(() =>
				result.current.chooseFiles([
					csvFile(CSV, 'products.csv', 1_700_000_000_000),
				]),
			);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'submit',
				canRetrySubmit: true,
			});
			expect(result.current.canStart).toBe(false);
			expect(result.current.lastStartUnsure).toBe(false);
			await act(() => result.current.retrySubmit());

			expect(flow.steps()).toStrictEqual([
				'slip',
				'bucket',
				'pipelines',
				'pipelines',
			]);
			const [first, resent] = flow.submits();
			expect(resent.idempotencyKey).toBe(first.idempotencyKey);
		});

		it('WHEN several files are dropped after the submit got no answer THEN none is taken, and Try again still resends the same key while Start stays off', async () => {
			const flow = answerFlow({ pipelines: [() => HttpResponse.error()] });
			const { result } = renderFlow();
			await pick(result);
			await act(() => result.current.start('pipeline'));

			await act(() =>
				result.current.chooseFiles([csvFile(), csvFile(CSV, 'other.csv')]),
			);
			expect(result.current.fileProblem).toBe('Drop one file at a time.');
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'submit',
				canRetrySubmit: true,
			});
			expect(result.current.canStart).toBe(false);
			expect(result.current.canRetrySubmit).toBe(true);
			expect(result.current.lastStartUnsure).toBe(false);
			await act(() => result.current.retrySubmit());

			const [first, resent] = flow.submits();
			expect(flow.submits()).toHaveLength(2);
			expect(resent.idempotencyKey).toBe(first.idempotencyKey);
			expect(result.current.fileProblem).toBeNull();
		});

		it('WHEN another file is chosen after the submit got no answer THEN Start comes back under a warning that stays until a later submit is answered', async () => {
			const flow = answerFlow({ pipelines: [() => HttpResponse.error()] });
			const { result } = renderFlow();
			await pick(result, csvFile(CSV, 'products.csv', 1_700_000_000_000));
			await act(() => result.current.start('pipeline'));

			await pick(result, csvFile(CSV, 'products.csv', 1_700_000_000_001));
			expect(result.current.lastStartUnsure).toBe(true);
			expect(result.current.canStart).toBe(true);
			expect(result.current.canRetrySubmit).toBe(false);
			await pick(result, csvFile(CSV, 'other.csv'));
			expect(result.current.lastStartUnsure).toBe(true);
			await act(() => result.current.start('import-only'));

			expect(flow.steps()).toStrictEqual([
				'slip',
				'bucket',
				'pipelines',
				'slip',
				'bucket',
				'jobs',
			]);
			expect(result.current.state.status).toBe('done');
			expect(result.current.lastStartUnsure).toBe(false);
		});

		it('WHEN the run after a doubtful submit ends before it submits THEN the may-have-started warning stays', async () => {
			const flow = answerFlow({
				pipelines: [() => HttpResponse.error()],
				bucket: [noContent, s3Error(403, 'SignatureDoesNotMatch')],
			});
			const { result } = renderFlow();
			await pick(result);
			await act(() => result.current.start('pipeline'));
			await pick(result, csvFile(CSV, 'other.csv'));

			await act(() => result.current.start('import-only'));

			expect(flow.steps()).toStrictEqual([
				'slip',
				'bucket',
				'pipelines',
				'slip',
				'bucket',
			]);
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'upload',
			});
			expect(result.current.lastStartUnsure).toBe(true);
		});

		it('WHEN a later submit is refused for good THEN the may-have-started warning clears', async () => {
			answerFlow({
				pipelines: [() => HttpResponse.error()],
				jobs: [() => fail(422, 'UPLOAD_NOT_FOUND', 'Upload not found')],
			});
			const { result } = renderFlow();
			await pick(result);
			await act(() => result.current.start('pipeline'));
			await pick(result, csvFile(CSV, 'other.csv'));
			expect(result.current.lastStartUnsure).toBe(true);

			await act(() => result.current.start('import-only'));

			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'submit',
				error: { code: 'UPLOAD_NOT_FOUND' },
			});
			expect(result.current.lastStartUnsure).toBe(false);
		});

		it('WHEN a later submit gets no answer either THEN the may-have-started warning stays beside its Try again', async () => {
			answerFlow({
				pipelines: [() => HttpResponse.error()],
				jobs: [() => HttpResponse.error()],
			});
			const { result } = renderFlow();
			await pick(result);
			await act(() => result.current.start('pipeline'));
			await pick(result, csvFile(CSV, 'other.csv'));

			await act(() => result.current.start('import-only'));

			expect(result.current.canRetrySubmit).toBe(true);
			expect(result.current.lastStartUnsure).toBe(true);
		});

		it('WHEN Try again is clicked twice at once THEN one resend goes out', async () => {
			const flow = answerFlow({ pipelines: [() => HttpResponse.error()] });
			const { result } = renderFlow();
			await pick(result);
			await act(() => result.current.start('pipeline'));

			const { retrySubmit } = result.current;
			await act(() => Promise.all([retrySubmit(), retrySubmit()]));

			expect(flow.submits()).toHaveLength(2);
		});

		it('WHEN a pipeline is already running THEN Try again keeps the key, and Import only is a new click with a new key and a new upload', async () => {
			const flow = answerFlow({
				pipelines: [
					() =>
						fail(429, 'TOO_MANY_RUNNING_PIPELINES', 'A pipeline is running'),
					() =>
						fail(429, 'TOO_MANY_RUNNING_PIPELINES', 'A pipeline is running'),
				],
			});
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));
			expect(result.current.failure).toBe(
				'A pipeline is already running. Wait for it to finish.',
			);
			expect(result.current.canRetrySubmit).toBe(true);
			expect(result.current.canStart).toBe(true);
			await act(() => result.current.retrySubmit());
			await act(() => result.current.start('import-only'));

			expect(flow.steps()).toStrictEqual([
				'slip',
				'bucket',
				'pipelines',
				'pipelines',
				'slip',
				'bucket',
				'jobs',
			]);
			const [first, resent, importOnly] = flow.submits();
			expect(resent.idempotencyKey).toBe(first.idempotencyKey);
			expect(importOnly.idempotencyKey).toMatch(UUID);
			expect(importOnly.idempotencyKey).not.toBe(first.idempotencyKey);
			expect(importOnly.body).toStrictEqual({
				type: 'import.csv',
				payload: { key: flow.slips[1].key },
			});
		});

		it('WHEN the key was used for another body (IDEMPOTENCY_KEY_REUSED) THEN no Try again is offered and the next Start uses a new key', async () => {
			const flow = answerFlow({
				pipelines: [
					() => fail(422, 'IDEMPOTENCY_KEY_REUSED', 'Idempotency key reused'),
				],
			});
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('pipeline'));
			expect(result.current.state).toMatchObject({
				status: 'failed',
				step: 'submit',
				canRetrySubmit: false,
			});
			expect(result.current.failure).toBe(
				'Something went wrong. Please try again.',
			);
			await act(() => result.current.retrySubmit());
			await act(() => result.current.start('pipeline'));

			const [reused, next] = flow.submits();
			expect(flow.submits()).toHaveLength(2);
			expect(next.idempotencyKey).toMatch(UUID);
			expect(next.idempotencyKey).not.toBe(reused.idempotencyKey);
			expect(result.current.state.status).toBe('done');
		});

		it('WHEN the upload is gone (UPLOAD_NOT_FOUND) THEN no Try again is offered and it asks for the file again', async () => {
			answerFlow({
				jobs: [() => fail(422, 'UPLOAD_NOT_FOUND', 'Upload not found')],
			});
			const { result } = renderFlow();
			await pick(result);

			await act(() => result.current.start('import-only'));

			expect(result.current.canRetrySubmit).toBe(false);
			expect(result.current.failure).toBe(
				"The upload didn't finish, or has expired. Please choose the file again.",
			);
		});
	});

	describe('WHEN the screen goes away mid-flight', () => {
		it('WHEN it unmounts during the upload THEN the upload is aborted and nothing is submitted, even when S3 answers late', async () => {
			const abort = vi.spyOn(XMLHttpRequest.prototype, 'abort');
			const upload = hold(noContent);
			const flow = answerFlow({ bucket: [upload.answer] });
			const { result, unmount } = renderFlow();
			await pick(result);

			let running!: Promise<void>;
			act(() => {
				running = result.current.start('pipeline');
			});
			await waitFor(() =>
				expect(result.current.state.status).toBe('uploading'),
			);
			unmount();
			await running;
			upload.release();
			await new Promise((resolve) => setTimeout(resolve, 50));

			expect(abort).toHaveBeenCalled();
			expect(flow.steps()).toStrictEqual(['slip', 'bucket']);
			expect(router.push).not.toHaveBeenCalled();
		});

		it('WHEN it unmounts while the slip is on its way THEN nothing is uploaded', async () => {
			const slip = hold(() => ok(uploadSlip({ url: BUCKET_URL })));
			const flow = answerFlow({ slip: [slip.answer] });
			const { result, unmount } = renderFlow();
			await pick(result);

			let running!: Promise<void>;
			act(() => {
				running = result.current.start('pipeline');
			});
			await waitFor(() => expect(flow.steps()).toStrictEqual(['slip']));
			unmount();
			slip.release();
			await running;

			expect(flow.steps()).toStrictEqual(['slip']);
		});

		it('WHEN it unmounts while the submit is on its way THEN it doesn’t navigate afterwards', async () => {
			const submit = hold(() => ok(startedPipeline(), { status: 202 }));
			const flow = answerFlow({ pipelines: [submit.answer] });
			const { result, unmount } = renderFlow();
			await pick(result);

			let running!: Promise<void>;
			act(() => {
				running = result.current.start('pipeline');
			});
			await waitFor(() => expect(flow.submits()).toHaveLength(1));
			unmount();
			submit.release();
			await running;

			expect(router.push).not.toHaveBeenCalled();
		});
	});
});

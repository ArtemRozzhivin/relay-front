// @vitest-environment node
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { API_ROUTES } from '@/shared/config';

import {
	fakeUuid,
	job,
	pipeline,
	product,
	submittedJob,
} from '@/__tests__/fixtures';

import { expectOffContractAnswer, takeContractFailure } from './contract';
import { apiUrl, appUrl, fail, ok, page } from './relay-envelope';
import { server } from './server';

type Method = 'get' | 'post' | 'delete';

async function answer(
	method: Method,
	url: string,
	resolver: () => Response,
): Promise<void> {
	server.use(http[method](url, resolver));
	await fetch(url, { method: method.toUpperCase() });
}

describe('the Relay contract check', () => {
	it('WHEN an answer lacks a field the document requires THEN the failure names the method, path, status and field', async () => {
		const id = fakeUuid();
		const { userId: _userId, ...withoutOwner } = job({ id });

		await answer('get', `${apiUrl}${API_ROUTES.JOBS.BY_ID(id)}`, () =>
			ok(withoutOwner),
		);

		const failure = await takeContractFailure();
		expect(failure).toContain(`GET /jobs/${id} → 200`);
		expect(failure).toContain("body/data must have required property 'userId'");
	});

	it('WHEN every answer matches the document THEN there is no failure', async () => {
		const done = pipeline({ status: 'COMPLETED' });

		await answer('get', `${apiUrl}${API_ROUTES.JOBS.BY_ID(fakeUuid())}`, () =>
			ok(job({ type: 'ai.enrich', status: 'SUCCEEDED' })),
		);
		await answer('get', `${apiUrl}${API_ROUTES.PIPELINES.BY_ID(done.id)}`, () =>
			ok(done),
		);
		await answer('post', `${apiUrl}${API_ROUTES.JOBS.CREATE}`, () =>
			ok(submittedJob(), { status: 202 }),
		);
		await answer('post', `${apiUrl}${API_ROUTES.JOBS.CANCEL(fakeUuid())}`, () =>
			fail(409, 'JOB_ALREADY_FINISHED', 'The job has already finished'),
		);

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN a product has no image THEN its null image passes, though the document marks it nullable beside a oneOf', async () => {
		await answer('get', `${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () =>
			ok(page([product({ imageUrl: null })])),
		);

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN a path is both a literal route and a template THEN the literal route is checked', async () => {
		await answer('get', `${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}`, () =>
			ok(page([job({ status: 'DEAD_LETTERED' })])),
		);

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN an error answer has no requestId THEN it fails the default schema', async () => {
		await answer('get', `${apiUrl}${API_ROUTES.JOBS.LIST}`, () =>
			fail(500, 'INTERNAL_ERROR', 'Internal server error', {
				requestId: null,
			}),
		);

		const failure = await takeContractFailure();
		expect(failure).toContain("against GET /jobs's default schema");
		expect(failure).toContain("body must have required property 'requestId'");
	});

	it('WHEN a success comes with a status the document does not give THEN it fails', async () => {
		await answer('post', `${apiUrl}${API_ROUTES.JOBS.CREATE}`, () =>
			ok(submittedJob()),
		);

		await expect(takeContractFailure()).resolves.toContain(
			'POST /jobs answers 202 on success, not 200',
		);
	});

	it('WHEN a route Relay does not publish is answered THEN it fails', async () => {
		await answer('get', `${apiUrl}/jobs/${fakeUuid()}/logs`, () => ok([]));

		await expect(takeContractFailure()).resolves.toMatch(
			/Relay publishes no route at \/jobs\/[0-9a-f-]+\/logs/,
		);
	});

	it('WHEN a published path is answered for a method it lacks THEN it fails', async () => {
		await answer(
			'delete',
			`${apiUrl}${API_ROUTES.JOBS.BY_ID(fakeUuid())}`,
			() => ok(job()),
		);

		await expect(takeContractFailure()).resolves.toContain(
			'Relay publishes only GET /jobs/{id} here',
		);
	});

	it('WHEN a success answers a path id that is not a UUID THEN it fails', async () => {
		await answer('get', `${apiUrl}${API_ROUTES.JOBS.BY_ID('job-1')}`, () =>
			ok(job()),
		);

		const failure = await takeContractFailure();
		expect(failure).toContain(
			'path parameter id must match format "uuid", got "job-1"',
		);
		expect(failure).toContain(
			'Relay answers 400 VALIDATION_FAILED to that path, never 200',
		);
	});

	it('WHEN a 400 answers a path id that is not a UUID THEN it passes', async () => {
		await answer('get', `${apiUrl}${API_ROUTES.JOBS.BY_ID('job-1')}`, () =>
			fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
				details: ['Invalid UUID'],
			}),
		);

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN a success has no JSON body THEN it fails', async () => {
		await answer(
			'get',
			`${apiUrl}${API_ROUTES.JOBS.LIST}`,
			() => new HttpResponse('ok', { status: 200 }),
		);

		await expect(takeContractFailure()).resolves.toContain(
			'GET /jobs answers JSON on success',
		);
	});

	it('WHEN a JSON body does not parse THEN it fails', async () => {
		await answer(
			'get',
			`${apiUrl}${API_ROUTES.JOBS.LIST}`,
			() =>
				new HttpResponse('{"success":', {
					headers: { 'Content-Type': 'application/json' },
				}),
		);

		await expect(takeContractFailure()).resolves.toContain(
			"the body isn't JSON",
		);
	});

	it.each<[string, Method, string, () => Response]>([
		[
			'an admin route, which Relay leaves out of the document',
			'get',
			`${apiUrl}${API_ROUTES.ADMIN.API_KEYS.LIST}`,
			() => ok({}),
		],
		[
			"the app's own session route",
			'post',
			`${appUrl}/api/session/refresh`,
			() => ok({}),
		],
		[
			'another origin',
			'post',
			'https://example-bucket.s3.eu-central-1.amazonaws.com/',
			() => new HttpResponse(null, { status: 204 }),
		],
		[
			'an error that is not JSON',
			'get',
			`${apiUrl}${API_ROUTES.JOBS.LIST}`,
			() =>
				new HttpResponse('<html>Bad gateway</html>', {
					status: 502,
					headers: { 'Content-Type': 'text/html' },
				}),
		],
	])(
		'WHEN the answer is %s THEN it is not checked',
		async (_label, method, url, resolver) => {
			await answer(method, url, resolver);

			await expect(takeContractFailure()).resolves.toBeNull();
		},
	);

	it('WHEN a test expects an off-contract answer and sends one THEN there is no failure', async () => {
		expectOffContractAnswer('a test of the off-contract opt-out');

		await answer('get', `${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok({}));

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN a test expects an off-contract answer and every answer keeps the contract THEN the failure says to remove the opt-out', async () => {
		expectOffContractAnswer('a test of the off-contract opt-out');

		await answer('get', `${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([])));

		await expect(takeContractFailure()).resolves.toContain(
			'Remove the opt-out',
		);
	});

	it('WHEN the opt-out names no reason THEN it throws', () => {
		expect(() => expectOffContractAnswer(' ')).toThrow(
			'say why the answer is off-contract',
		);
	});
});

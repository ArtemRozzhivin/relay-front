// @vitest-environment node
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { API_ROUTES } from '@/shared/config';

import {
	apiKey,
	fakeUuid,
	job,
	pipeline,
	product,
	startedPipeline,
	submittedJob,
} from '@/__tests__/fixtures';

import {
	expectOffContractAnswer,
	expectOffContractRequest,
	takeContractFailure,
} from './contract';
import {
	apiUrl,
	appUrl,
	fail,
	ok,
	page,
	pageWithTotal,
} from './relay-envelope';
import { server, takeUnhandledRequests } from './server';

type Method = 'get' | 'post' | 'delete';

async function answer(
	method: Method,
	url: string,
	resolver: (info: { request: Request }) => Response | Promise<Response>,
	init: RequestInit = {},
): Promise<void> {
	server.use(http[method](url.split('?')[0], resolver));
	await fetch(url, { ...init, method: method.toUpperCase() });
}

const refused = () =>
	fail(400, 'VALIDATION_FAILED', 'Request validation failed', {
		details: ['refused'],
	});

const json = (
	body: unknown,
	headers: Record<string, string> = {},
): RequestInit => ({
	body: typeof body === 'string' ? body : JSON.stringify(body),
	headers: { 'Content-Type': 'application/json', ...headers },
});

const withKey = (body: unknown) =>
	json(body, { 'Idempotency-Key': fakeUuid() });

const uploadKey = () => `uploads/${fakeUuid()}/${fakeUuid()}.csv`;

const mockJob = { type: 'MOCK', payload: { durationMs: 100 } };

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
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.JOBS.CREATE}`,
			() => ok(submittedJob(), { status: 202 }),
			withKey(mockJob),
		);
		await answer('post', `${apiUrl}${API_ROUTES.JOBS.CANCEL(fakeUuid())}`, () =>
			fail(409, 'JOB_ALREADY_FINISHED', 'The job has already finished'),
		);

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN a product has no image THEN its null image passes, though the document marks it nullable beside a oneOf', async () => {
		await answer('get', `${apiUrl}${API_ROUTES.PRODUCTS.LIST}`, () =>
			ok(pageWithTotal([product({ imageUrl: null })])),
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
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.JOBS.CREATE}`,
			() => ok(submittedJob()),
			withKey(mockJob),
		);

		await expect(takeContractFailure()).resolves.toContain(
			'POST /jobs answers 202 on success, not 200',
		);
	});

	it('WHEN a success answers a path id that is not a UUID THEN it fails', async () => {
		expectOffContractRequest('a test of the answer to a malformed id');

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

	it('WHEN a 400 answers a path id that is not a UUID THEN the answer passes', async () => {
		expectOffContractRequest('a test of the answer to a malformed id');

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

describe('the Relay request check', () => {
	it('WHEN every request matches the document THEN there is no failure', async () => {
		const id = fakeUuid();

		await answer(
			'get',
			`${apiUrl}${API_ROUTES.JOBS.LIST}?status=QUEUED&type=ai.enrich&limit=50`,
			() => ok(page([])),
		);
		await answer(
			'get',
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}?errorCode=ATTEMPTS_EXHAUSTED&deadLetteredFrom=2026-12-01T00:00:00.000Z`,
			() => ok(page([])),
		);
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.JOBS.CREATE}`,
			() => ok(submittedJob(), { status: 202 }),
			withKey(mockJob),
		);
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`,
			() => ok(startedPipeline(), { status: 202 }),
			withKey({ key: uploadKey() }),
		);
		await answer('post', `${apiUrl}${API_ROUTES.JOBS.CANCEL(id)}`, () =>
			ok(job({ id, status: 'CANCELLED' }), { status: 202 }),
		);

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN a request breaks the document THEN the failure names the method, the URL with its query and what is wrong', async () => {
		await answer('get', `${apiUrl}${API_ROUTES.JOBS.LIST}?limit=500`, refused);

		const failure = await takeContractFailure();
		expect(failure).toMatch(
			/^The app sent 1 Relay request\(s\) the API's OpenAPI document \(src\/shared\/api\/msw\/relay-openapi\.json\) doesn't allow\./,
		);
		expect(failure).toContain(
			'expectOffContractRequest(reason) in a test that sends one on purpose:\n' +
				'GET /jobs?limit=500\n' +
				'    query parameter limit must be <= 100, got 500',
		);
	});

	it('WHEN a request goes to a route Relay does not publish THEN it fails', async () => {
		await answer('get', `${apiUrl}/jobs/${fakeUuid()}/logs`, () => ok([]));

		await expect(takeContractFailure()).resolves.toMatch(
			/Relay publishes no route at \/jobs\/[0-9a-f-]+\/logs/,
		);
	});

	it('WHEN a published path is sent a method it lacks THEN it fails', async () => {
		await answer(
			'delete',
			`${apiUrl}${API_ROUTES.JOBS.BY_ID(fakeUuid())}`,
			() => ok(job()),
		);

		await expect(takeContractFailure()).resolves.toContain(
			'Relay publishes only GET /jobs/{id} here',
		);
	});

	it('WHEN a path id is not a UUID THEN it fails, though Relay refuses it with a 400', async () => {
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.JOBS.CANCEL('job-1')}`,
			refused,
		);

		await expect(takeContractFailure()).resolves.toContain(
			'POST /jobs/job-1/cancel\n    path parameter id must match format "uuid", got "job-1"',
		);
	});

	it.each([
		[
			'a parameter the route does not take',
			'?page=2',
			"query parameter page isn't one GET /jobs takes",
		],
		[
			'a number out of range',
			'?limit=0',
			'query parameter limit must be >= 1, got 0',
		],
		[
			'a number that is not one',
			'?limit=ten',
			'query parameter limit must be integer, got "ten"',
		],
		[
			'a value outside the enum',
			'?status=FAILED',
			'query parameter status must be one of "QUEUED", "RUNNING", "SUCCEEDED", "DEAD_LETTERED", "CANCELLED", got "FAILED"',
		],
		[
			'a parameter sent twice',
			'?status=QUEUED&status=RUNNING',
			'query parameter status is sent 2 times; GET /jobs takes one',
		],
	])('WHEN the query has %s THEN it fails', async (_label, query, problem) => {
		await answer('get', `${apiUrl}${API_ROUTES.JOBS.LIST}${query}`, refused);

		await expect(takeContractFailure()).resolves.toContain(
			`GET /jobs${query}\n    ${problem}`,
		);
	});

	it('WHEN a date filter is not an ISO instant THEN it fails', async () => {
		await answer(
			'get',
			`${apiUrl}${API_ROUTES.JOBS.DEAD_LETTERS}?deadLetteredFrom=yesterday`,
			refused,
		);

		await expect(takeContractFailure()).resolves.toContain(
			'query parameter deadLetteredFrom must match format "date-time", got "yesterday"',
		);
	});

	it.each([
		['once each', '?enrichment=FAILED&category=kitchen'],
		[
			'repeated, beside the other filters',
			'?q=mug&priceMin=0&priceMax=999999999&currency=eur&enrichment=READY&enrichment=FAILED&category=kitchen&category=home&limit=100',
		],
	])(
		'WHEN a parameter that takes one value or several is sent %s with known values THEN there is no failure',
		async (_label, query) => {
			await answer('get', `${apiUrl}${API_ROUTES.PRODUCTS.LIST}${query}`, () =>
				ok(pageWithTotal([])),
			);

			await expect(takeContractFailure()).resolves.toBeNull();
		},
	);

	const ENRICHMENTS = '"PENDING", "READY", "FAILED"';

	it.each([
		[
			'several values as a comma list',
			'?enrichment=READY,FAILED',
			`query parameter enrichment must be one of ${ENRICHMENTS}, got "READY,FAILED"`,
		],
		[
			'an unknown value among repeated ones',
			'?enrichment=READY&enrichment=DONE',
			`query parameter enrichment/1 must be one of ${ENRICHMENTS}, got "DONE"`,
		],
		[
			'an unknown value sent once',
			'?category=garden',
			'query parameter category must be one of "apparel", "footwear", "accessories", "beauty", "home", "kitchen", "electronics", "toys", "sports", "books", "food", "other", got "garden"',
		],
		[
			'an empty value',
			'?enrichment=',
			`query parameter enrichment must be one of ${ENRICHMENTS}, got ""`,
		],
		[
			'a price in a fraction of a cent',
			'?priceMin=49.99',
			'query parameter priceMin must be integer, got 49.99',
		],
		[
			'a single-value parameter repeated',
			'?priceMax=100&priceMax=200',
			'query parameter priceMax is sent 2 times; GET /products takes one',
		],
	])(
		'WHEN the products query has %s THEN it fails',
		async (_label, query, problem) => {
			await answer(
				'get',
				`${apiUrl}${API_ROUTES.PRODUCTS.LIST}${query}`,
				refused,
			);

			await expect(takeContractFailure()).resolves.toContain(
				`GET /products${query}\n    ${problem}`,
			);
		},
	);

	it.each([
		['missing', {}],
		['blank', { 'Idempotency-Key': '  ' }],
	])('WHEN a required header is %s THEN it fails', async (_label, headers) => {
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.PIPELINES.CREATE}`,
			() => fail(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Idempotency-Key required'),
			json({ key: uploadKey() }, headers),
		);

		await expect(takeContractFailure()).resolves.toContain(
			'POST /pipelines\n    header Idempotency-Key is missing; POST /pipelines requires it',
		);
	});

	it('WHEN the body breaks the schema THEN the failure names the field', async () => {
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.API_KEYS.CREATE}`,
			refused,
			json({ name: 'ci', scopes: ['admin'] }),
		);

		const failure = await takeContractFailure();
		expect(failure).toContain(
			"POST /api-keys\n    against POST /api-keys's request body schema:",
		);
		expect(failure).toContain(
			'body/scopes/0 must be one of "read", "write", got "admin"',
		);
	});

	it("WHEN a job body breaks its type's payload THEN only that type's problems are listed", async () => {
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.JOBS.CREATE}`,
			refused,
			withKey({ type: 'MOCK', payload: { durationMs: -1 } }),
		);

		const failure = await takeContractFailure();
		expect(failure).toContain(
			"against POST /jobs's request body schema:\n    body/payload/durationMs must be >= 0, got -1",
		);
		expect(failure).not.toContain('CHARGE');
		expect(failure).not.toContain('oneOf');
	});

	it.each<[string, string, RequestInit, string]>([
		[
			'a body where the route takes none',
			API_ROUTES.JOBS.CANCEL(fakeUuid()),
			json({}),
			'POST /jobs/{id}/cancel takes no body, got {}',
		],
		[
			'no body where one is required',
			API_ROUTES.API_KEYS.CREATE,
			{},
			'POST /api-keys requires a body; none was sent',
		],
		[
			'a body that is not JSON',
			API_ROUTES.API_KEYS.CREATE,
			json('name=ci'),
			"the body isn't JSON: name=ci",
		],
		[
			'a body of another type',
			API_ROUTES.API_KEYS.CREATE,
			{ body: 'name=ci' },
			'POST /api-keys takes a body of application/json, not text/plain;charset=UTF-8',
		],
	])(
		'WHEN the request has %s THEN it fails',
		async (_label, path, init, problem) => {
			await answer('post', `${apiUrl}${path}`, refused, init);

			await expect(takeContractFailure()).resolves.toContain(problem);
		},
	);

	it('WHEN the handler reads the body THEN the check still reads it', async () => {
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.API_KEYS.CREATE}`,
			async ({ request }) => {
				await request.json();
				return refused();
			},
			json({ name: '', scopes: ['read'] }),
		);

		await expect(takeContractFailure()).resolves.toContain(
			'body/name must NOT have fewer than 1 characters, got ""',
		);
	});

	it('WHEN the request is answered with a network error THEN it is still checked', async () => {
		await answer(
			'post',
			`${apiUrl}${API_ROUTES.JOBS.CREATE}`,
			() => HttpResponse.error(),
			json(mockJob),
		).catch(() => undefined);

		await expect(takeContractFailure()).resolves.toContain(
			'header Idempotency-Key is missing; POST /jobs requires it',
		);
	});

	it.each<[string, Method, string, RequestInit]>([
		[
			'to an admin route, which Relay leaves out of the document',
			'get',
			`${apiUrl}${API_ROUTES.ADMIN.API_KEYS.LIST}?page=2`,
			{},
		],
		[
			"to the app's own session route",
			'post',
			`${appUrl}/api/session/refresh`,
			json({ unexpected: true }),
		],
		[
			'to another origin',
			'post',
			'https://example-bucket.s3.eu-central-1.amazonaws.com/',
			{ body: 'file' },
		],
	])(
		'WHEN the request goes %s THEN it is not checked',
		async (_label, method, url, init) => {
			await answer(method, url, () => ok({}), init);

			await expect(takeContractFailure()).resolves.toBeNull();
		},
	);

	it('WHEN no handler answers a request THEN only the unhandled-request check reports it', async () => {
		await fetch(`${apiUrl}/nowhere`).catch(() => undefined);

		await expect(takeContractFailure()).resolves.toBeNull();
		expect(takeUnhandledRequests()).toStrictEqual([`GET ${apiUrl}/nowhere`]);
	});

	it('WHEN a test expects an off-contract request and sends one THEN there is no failure', async () => {
		expectOffContractRequest('a test of the off-contract opt-out');

		await answer('get', `${apiUrl}${API_ROUTES.JOBS.LIST}?page=2`, refused);

		await expect(takeContractFailure()).resolves.toBeNull();
	});

	it('WHEN a test expects an off-contract request and every request keeps the contract THEN the failure says to remove the opt-out', async () => {
		expectOffContractRequest('a test of the off-contract opt-out');

		await answer('get', `${apiUrl}${API_ROUTES.JOBS.LIST}`, () => ok(page([])));

		await expect(takeContractFailure()).resolves.toBe(
			"expectOffContractRequest('a test of the off-contract opt-out'): every Relay request MSW answered kept the OpenAPI document. Remove the opt-out.",
		);
	});

	it('WHEN only the answer is opted out THEN an off-contract request still fails', async () => {
		expectOffContractAnswer('a test of the off-contract opt-out');

		await answer('get', `${apiUrl}${API_ROUTES.API_KEYS.LIST}?limit=10`, () =>
			ok({ items: [apiKey()] }),
		);

		const failure = await takeContractFailure();
		expect(failure).toContain(
			"query parameter limit isn't one GET /api-keys takes",
		);
		expect(failure).not.toContain('Relay answer(s)');
	});

	it('WHEN the request opt-out names no reason THEN it throws', () => {
		expect(() => expectOffContractRequest('')).toThrow(
			'say why the request is off-contract',
		);
	});
});

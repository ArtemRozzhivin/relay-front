import type { SetupServer } from 'msw/node';

import { apiUrl } from './relay-envelope';

// Relay leaves its admin routes out of the document on purpose (@ApiExcludeController).
const UNDOCUMENTED_PATH = /^\/admin(\/|$)/;

const DOCUMENT =
	"the API's OpenAPI document (src/shared/api/msw/relay-openapi.json)";

const apiOrigin = new URL(apiUrl).origin;

type Side = 'request' | 'answer';

const SIDES: Record<
	Side,
	{ optOut: string; found: (count: number) => string; keptAll: string }
> = {
	request: {
		optOut: 'expectOffContractRequest',
		found: (count) =>
			`The app sent ${count} Relay request(s) ${DOCUMENT} doesn't allow. ` +
			`Fix the test, or the app if it builds them; call expectOffContractRequest(reason) in a test that sends one on purpose:`,
		keptAll: 'every Relay request MSW answered kept the OpenAPI document',
	},
	answer: {
		optOut: 'expectOffContractAnswer',
		found: (count) =>
			`MSW gave ${count} Relay answer(s) ${DOCUMENT} doesn't allow. ` +
			`Fix the test data, or call expectOffContractAnswer(reason) in a test that sends it on purpose:`,
		keptAll: 'every mocked Relay answer kept the OpenAPI document',
	},
};

const violations: Record<Side, string[]> = { request: [], answer: [] };
const offContractReasons: Record<Side, string | null> = {
	request: null,
	answer: null,
};
const pending = new Set<Promise<void>>();
const startedRequests = new Map<string, Request>();

/**
 * Lets the current test's mocked Relay answers break the OpenAPI document, for a test that sends
 * one on purpose. The test then fails if none of them does.
 */
export function expectOffContractAnswer(reason: string): void {
	expectOffContract('answer', reason);
}

/**
 * Lets the current test send Relay requests the OpenAPI document refuses, for a test that sends
 * one on purpose. The test then fails if none of them does.
 */
export function expectOffContractRequest(reason: string): void {
	expectOffContract('request', reason);
}

export function watchRelayContract(events: SetupServer['events']): void {
	// Cloned before any handler runs: a resolver that reads the body consumes the original.
	events.on('request:start', ({ request, requestId }) => {
		if (isDocumented(request)) startedRequests.set(requestId, request.clone());
	});
	// On a match rather than a mocked answer, so a request answered with a network error is checked too.
	events.on('request:match', ({ requestId }) => {
		const request = startedRequests.get(requestId);
		if (request === undefined) return;

		check('request', `${request.method} ${request.url}`, () =>
			import('./request-violation').then(({ findRequestViolation }) =>
				findRequestViolation(request, new URL(request.url)),
			),
		);
	});
	events.on('request:end', ({ requestId }) => {
		startedRequests.delete(requestId);
	});
	events.on('response:mocked', ({ request, response }) => {
		if (!isDocumented(request)) return;

		check(
			'answer',
			`${request.method} ${request.url} → ${response.status}`,
			() =>
				import('./answer-violation').then(({ findAnswerViolation }) =>
					findAnswerViolation(request, new URL(request.url), response),
				),
		);
	});
}

export async function takeContractFailure(): Promise<string | null> {
	while (pending.size > 0) await Promise.all(pending);
	startedRequests.clear();

	const failures = (['request', 'answer'] as const)
		.map(sideFailure)
		.filter((failure) => failure !== null);
	return failures.length === 0 ? null : failures.join('\n\n');
}

function expectOffContract(side: Side, reason: string): void {
	if (reason.trim() === '') {
		throw new Error(
			`${SIDES[side].optOut}(reason): say why the ${side} is off-contract.`,
		);
	}
	offContractReasons[side] = reason;
}

function isDocumented(request: Request): boolean {
	const url = new URL(request.url);
	return url.origin === apiOrigin && !UNDOCUMENTED_PATH.test(url.pathname);
}

// The checks import Ajv and the document lazily, so a test file that calls no API doesn't pay for them.
function check(
	side: Side,
	exchange: string,
	find: () => Promise<string | null>,
): void {
	const checking = find()
		.then(
			(violation) => {
				if (violation !== null) violations[side].push(violation);
			},
			(error: unknown) => {
				violations[side].push(
					`${exchange}: the check failed: ${String(error)}`,
				);
			},
		)
		.finally(() => pending.delete(checking));
	pending.add(checking);
}

function sideFailure(side: Side): string | null {
	const { optOut, found, keptAll } = SIDES[side];
	const seen = violations[side].splice(0);
	const reason = offContractReasons[side];
	offContractReasons[side] = null;

	if (reason !== null) {
		return seen.length > 0
			? null
			: `${optOut}('${reason}'): ${keptAll}. Remove the opt-out.`;
	}
	if (seen.length === 0) return null;

	return [found(seen.length), ...seen].join('\n');
}

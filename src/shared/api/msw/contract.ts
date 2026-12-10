import { apiUrl } from './relay-envelope';

// Relay leaves its admin routes out of the document on purpose (@ApiExcludeController).
const UNDOCUMENTED_PATH = /^\/admin(\/|$)/;

const apiOrigin = new URL(apiUrl).origin;

const violations: string[] = [];
const pending = new Set<Promise<void>>();
let offContractReason: string | null = null;

/**
 * Lets the current test's mocked Relay answers break the OpenAPI document, for a test that sends
 * one on purpose. The test then fails if none of them does.
 */
export function expectOffContractAnswer(reason: string): void {
	if (reason.trim() === '') {
		throw new Error(
			'expectOffContractAnswer(reason): say why the answer is off-contract.',
		);
	}
	offContractReason = reason;
}

export function checkRelayAnswer(request: Request, response: Response): void {
	const url = new URL(request.url);
	if (url.origin !== apiOrigin || UNDOCUMENTED_PATH.test(url.pathname)) return;

	// Loaded on the first API answer, so a test file that makes none doesn't pay for Ajv and the document.
	const check = import('./contract-violation')
		.then(({ findContractViolation }) =>
			findContractViolation(request, url, response),
		)
		.then(
			(violation) => {
				if (violation !== null) violations.push(violation);
			},
			(error: unknown) => {
				violations.push(
					`${request.method} ${request.url} → ${response.status}: the check failed: ${String(error)}`,
				);
			},
		)
		.finally(() => pending.delete(check));
	pending.add(check);
}

export async function takeContractFailure(): Promise<string | null> {
	while (pending.size > 0) await Promise.all(pending);

	const found = violations.splice(0);
	const reason = offContractReason;
	offContractReason = null;

	if (reason !== null) {
		return found.length > 0
			? null
			: `expectOffContractAnswer('${reason}'): every mocked Relay answer kept the OpenAPI document. Remove the opt-out.`;
	}
	if (found.length === 0) return null;

	return (
		`MSW gave ${found.length} Relay answer(s) the API's OpenAPI document (src/shared/api/msw/relay-openapi.json) doesn't allow. ` +
		`Fix the test data, or call expectOffContractAnswer(reason) in a test that sends it on purpose:\n` +
		found.join('\n')
	);
}

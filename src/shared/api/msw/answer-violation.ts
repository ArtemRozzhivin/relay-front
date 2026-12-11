import {
	describeErrors,
	findOperation,
	isJson,
	pathParamProblems,
	truncate,
	validatorFor,
	violation,
} from './contract-document';

// Relay's pipes refuse a bad path with 400; guards (401, 403, 429), the body parser (413, 415) and a
// crash (5xx) can answer before them. Anything else would come from a handler that never runs.
const ANSWERS_TO_A_BAD_PATH = new Set([400, 401, 403, 413, 415, 429]);

export async function findAnswerViolation(
	request: Request,
	url: URL,
	response: Response,
): Promise<string | null> {
	const status = response.status;
	const answerViolation = (...problems: string[]) =>
		violation(
			`${request.method} ${url.pathname}${url.search} → ${status}`,
			problems,
		);

	// The request check reports an unpublished route or method.
	const found = findOperation(request.method, url.pathname);
	if (!('operation' in found)) return null;
	const { operation } = found;

	const documented =
		operation.responses[String(status)] ??
		operation.responses[`${String(status)[0]}XX`];
	const success = status >= 200 && status < 300;
	if (documented === undefined && success) {
		const statuses = Object.keys(operation.responses).filter(
			(key) => key !== 'default',
		);
		return answerViolation(
			`${operation.name} answers ${statuses.join(' or ')} on success, not ${status}`,
		);
	}
	const answer = documented ?? operation.responses.default;
	if (answer === undefined) {
		return answerViolation(`${operation.name} documents no ${status} answer`);
	}

	if (!ANSWERS_TO_A_BAD_PATH.has(status) && status < 500) {
		const problems = pathParamProblems(operation, url.pathname);
		if (problems.length > 0) {
			return answerViolation(
				...problems,
				`Relay answers 400 VALIDATION_FAILED to that path, never ${status}`,
			);
		}
	}

	const schema = answer.content?.['application/json']?.schema;
	if (schema === undefined) return null;

	if (!isJson(response.headers.get('content-type'))) {
		return success
			? answerViolation(
					`${operation.name} answers JSON on success, not a body of ${response.headers.get('content-type') ?? 'no type'}`,
				)
			: null;
	}

	const text = await response.text();
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return answerViolation(`the body isn't JSON: ${truncate(text)}`);
	}

	const validate = validatorFor(schema);
	if (validate(body)) return null;

	return answerViolation(
		`against ${operation.name}'s ${documented === undefined ? 'default' : status} schema:`,
		...describeErrors(validate.errors ?? [], 'body'),
	);
}

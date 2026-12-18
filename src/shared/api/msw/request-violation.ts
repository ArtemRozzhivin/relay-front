import {
	describeErrors,
	findOperation,
	isJson,
	type Operation,
	parameterProblems,
	pathParamProblems,
	queryForms,
	resolveRef,
	type Schema,
	truncate,
	validatorFor,
	violation,
} from './contract-document';

export async function findRequestViolation(
	request: Request,
	url: URL,
): Promise<string | null> {
	const heading = `${request.method} ${url.pathname}${url.search}`;

	const found = findOperation(request.method, url.pathname);
	if (!('operation' in found)) return violation(heading, [found.problem]);
	const { operation } = found;

	const problems = [
		...pathParamProblems(operation, url.pathname),
		...queryProblems(operation, url.searchParams),
		...headerProblems(operation, request.headers),
		...(await bodyProblems(operation, request)),
	];
	return problems.length === 0 ? null : violation(heading, problems);
}

function queryProblems(
	operation: Operation,
	search: URLSearchParams,
): string[] {
	const declared = operation.parameters.filter(
		(parameter) => parameter.in === 'query',
	);

	const problems = declared.flatMap((parameter) => {
		const root = `query parameter ${parameter.name}`;
		const values = search.getAll(parameter.name);
		if (values.length === 0) {
			return parameter.required === true ? [`${root} is required`] : [];
		}

		const { single, repeated } = queryForms(parameter.schema ?? {});
		if (single !== undefined && values.length === 1) {
			return parameterProblems(
				{ ...parameter, schema: single },
				fromText(values[0], single),
				root,
			);
		}
		if (repeated === undefined) {
			return [
				`${root} is sent ${values.length} times; ${operation.name} takes one`,
			];
		}
		const items = resolveRef((repeated.items as Schema | undefined) ?? {});
		return parameterProblems(
			{ ...parameter, schema: repeated },
			values.map((value) => fromText(value, items)),
			root,
		);
	});

	const unknown = [...new Set(search.keys())]
		.filter((name) => !declared.some((parameter) => parameter.name === name))
		.map((name) => `query parameter ${name} isn't one ${operation.name} takes`);

	return [...problems, ...unknown];
}

function headerProblems(operation: Operation, headers: Headers): string[] {
	return operation.parameters
		.filter((parameter) => parameter.in === 'header')
		.flatMap((parameter) => {
			const root = `header ${parameter.name}`;
			// Relay trims a header and refuses a blank one as missing.
			const value = headers.get(parameter.name)?.trim() ?? '';
			if (value === '') {
				return parameter.required === true
					? [`${root} is missing; ${operation.name} requires it`]
					: [];
			}
			return parameterProblems(
				parameter,
				fromText(value, resolveRef(parameter.schema ?? {})),
				root,
			);
		});
}

async function bodyProblems(
	operation: Operation,
	request: Request,
): Promise<string[]> {
	const text = await request.text();
	const expected = operation.requestBody;

	if (text === '') {
		return expected?.required === true
			? [`${operation.name} requires a body; none was sent`]
			: [];
	}
	if (expected === undefined) {
		return [`${operation.name} takes no body, got ${truncate(text)}`];
	}

	const contentType = request.headers.get('content-type');
	const mediaType = contentType?.split(';')[0].trim().toLowerCase() ?? '';
	const media = expected.content[mediaType];
	if (media === undefined) {
		return [
			`${operation.name} takes a body of ${Object.keys(expected.content).join(' or ')}, not ${contentType ?? 'one with no type'}`,
		];
	}
	if (!isJson(mediaType) || media.schema === undefined) return [];

	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return [`the body isn't JSON: ${truncate(text)}`];
	}

	const validate = validatorFor(media.schema);
	return validate(body)
		? []
		: [
				`against ${operation.name}'s request body schema:`,
				...describeErrors(validate.errors ?? [], 'body'),
			];
}

// A query or header value is text: Relay coerces it to the documented type before validating it.
function fromText(text: string, schema: Schema): unknown {
	switch (schema.type) {
		case 'integer':
		case 'number':
			return text.trim() !== '' && Number.isFinite(Number(text))
				? Number(text)
				: text;
		case 'boolean':
			return text === 'true' ? true : text === 'false' ? false : text;
		default:
			return text;
	}
}

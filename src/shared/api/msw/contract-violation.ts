import Ajv, { type ErrorObject, type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

import relayOpenApi from './relay-openapi.json';

type Schema = { [keyword: string]: unknown };
type Parameter = { name: string; in: string; schema?: Schema };
type ResponseObject = { content?: Record<string, { schema?: Schema }> };
type OperationObject = {
	parameters?: Parameter[];
	responses: Record<string, ResponseObject>;
};
type OpenApiDocument = {
	openapi: string;
	paths: Record<string, Record<string, unknown>>;
	components?: { schemas?: Record<string, Schema> };
};

type Operation = {
	name: string;
	method: string;
	pattern: RegExp;
	pathParams: Parameter[];
	responses: Record<string, ResponseObject>;
};

const document = relayOpenApi as unknown as OpenApiDocument;

if (!/^3\.0\.\d+$/.test(document.openapi)) {
	throw new Error(
		`relay-openapi.json is OpenAPI ${document.openapi}; the contract check reads 3.0 schemas only.`,
	);
}

const METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'];

const OPENAPI_ONLY = new Set([
	'nullable',
	'discriminator',
	'xml',
	'externalDocs',
	'example',
]);
const SCHEMA_LISTS = new Set(['allOf', 'anyOf', 'oneOf']);
const SCHEMA_VALUES = new Set(['items', 'additionalProperties', 'not']);
const EXCLUSIVE_BOUNDS = [
	['minimum', 'exclusiveMinimum'],
	['maximum', 'exclusiveMaximum'],
] as const;

// Relay's pipes refuse a bad path with 400; guards (401, 403, 429), the body parser (413, 415) and a
// crash (5xx) can answer before them. Anything else would come from a handler that never runs.
const ANSWERS_TO_A_BAD_PATH = new Set([400, 401, 403, 413, 415, 429]);

const components = document.components?.schemas ?? {};

const operations: Operation[] = Object.entries(document.paths)
	.flatMap(([template, pathItem]) => {
		const shared = (pathItem.parameters as Parameter[] | undefined) ?? [];
		return METHODS.filter((method) => method in pathItem).map((method) => {
			const operation = pathItem[method] as OperationObject;
			const parameters = [...shared, ...(operation.parameters ?? [])];
			const pathParams = templateParams(template).map(
				(name) =>
					parameters.find(
						(parameter) => parameter.in === 'path' && parameter.name === name,
					) ?? { name, in: 'path' },
			);
			return {
				name: `${method.toUpperCase()} ${template}`,
				method: method.toUpperCase(),
				pattern: templatePattern(template),
				pathParams,
				responses: operation.responses,
			};
		});
	})
	// A literal segment wins over a parameter: /jobs/dead-letters is not /jobs/{id}.
	.sort((a, b) => a.pathParams.length - b.pathParams.length);

const ajv = new Ajv({ allErrors: true, verbose: true, allowUnionTypes: true });
addFormats(ajv);

const validators = new WeakMap<object, ValidateFunction>();

export async function findContractViolation(
	request: Request,
	url: URL,
	response: Response,
): Promise<string | null> {
	const status = response.status;
	const heading = `${request.method} ${url.pathname}${url.search} → ${status}`;
	const violation = (...problems: string[]) =>
		[heading, ...problems.map((problem) => `    ${problem}`)].join('\n');

	const onPath = operations.filter((operation) =>
		operation.pattern.test(url.pathname),
	);
	if (onPath.length === 0) {
		return violation(`Relay publishes no route at ${url.pathname}`);
	}
	const operation = onPath.find(({ method }) => method === request.method);
	if (operation === undefined) {
		return violation(
			`Relay publishes only ${onPath.map(({ name }) => name).join(', ')} here`,
		);
	}

	const documented =
		operation.responses[String(status)] ??
		operation.responses[`${String(status)[0]}XX`];
	const success = status >= 200 && status < 300;
	if (documented === undefined && success) {
		const statuses = Object.keys(operation.responses).filter(
			(key) => key !== 'default',
		);
		return violation(
			`${operation.name} answers ${statuses.join(' or ')} on success, not ${status}`,
		);
	}
	const answer = documented ?? operation.responses.default;
	if (answer === undefined) {
		return violation(`${operation.name} documents no ${status} answer`);
	}

	if (!ANSWERS_TO_A_BAD_PATH.has(status) && status < 500) {
		const problems = pathParamProblems(operation, url.pathname);
		if (problems.length > 0) {
			return violation(
				...problems,
				`Relay answers 400 VALIDATION_FAILED to that path, never ${status}`,
			);
		}
	}

	const schema = answer.content?.['application/json']?.schema;
	if (schema === undefined) return null;

	if (!isJson(response.headers.get('content-type'))) {
		return success
			? violation(
					`${operation.name} answers JSON on success, not a body of ${response.headers.get('content-type') ?? 'no type'}`,
				)
			: null;
	}

	const text = await response.text();
	let body: unknown;
	try {
		body = JSON.parse(text);
	} catch {
		return violation(`the body isn't JSON: ${truncate(text)}`);
	}

	const validate = validatorFor(schema);
	if (validate(body)) return null;

	return violation(
		`against ${operation.name}'s ${documented === undefined ? 'default' : status} schema:`,
		...describeErrors(validate.errors ?? [], 'body'),
	);
}

function pathParamProblems(operation: Operation, pathname: string): string[] {
	const values = operation.pattern.exec(pathname)?.slice(1) ?? [];

	return operation.pathParams.flatMap((parameter, index) => {
		if (parameter.schema === undefined) return [];
		const value = decodeURIComponent(values[index] ?? '');
		const validate = validatorFor(parameter.schema);
		return validate(value)
			? []
			: describeErrors(
					validate.errors ?? [],
					`path parameter ${parameter.name}`,
				);
	});
}

function validatorFor(schema: Schema): ValidateFunction {
	const target = resolveRef(schema);
	let validate = validators.get(target);
	if (validate === undefined) {
		validate = ajv.compile(toJsonSchema(target) as Schema);
		validators.set(target, validate);
	}
	return validate;
}

function resolveRef(schema: Schema): Schema {
	if (typeof schema.$ref !== 'string') return schema;

	const name = schema.$ref.replace(/^#\/components\/schemas\//, '');
	const target = components[name];
	if (target === undefined) throw new Error(`Unknown $ref ${schema.$ref}`);
	return target;
}

// OpenAPI 3.0 schemas are a dialect of JSON Schema draft 4/5: rewrite their own keywords to draft 7.
function toJsonSchema(schema: unknown, resolving: string[] = []): unknown {
	if (!isSchema(schema)) return schema;

	if (typeof schema.$ref === 'string') {
		if (resolving.includes(schema.$ref)) {
			throw new Error(`Recursive $ref ${schema.$ref} isn't supported`);
		}
		return toJsonSchema(resolveRef(schema), [...resolving, schema.$ref]);
	}

	const sub = (value: unknown) => toJsonSchema(value, resolving);
	const converted: Schema = {};
	for (const [keyword, value] of Object.entries(schema)) {
		if (OPENAPI_ONLY.has(keyword) || keyword.startsWith('x-')) continue;

		if (keyword === 'properties') {
			converted.properties = Object.fromEntries(
				Object.entries(value as Schema).map(([name, property]) => [
					name,
					sub(property),
				]),
			);
		} else if (SCHEMA_LISTS.has(keyword)) {
			converted[keyword] = (value as unknown[]).map(sub);
		} else if (SCHEMA_VALUES.has(keyword)) {
			converted[keyword] = sub(value);
		} else {
			converted[keyword] = value;
		}
	}

	for (const [bound, exclusive] of EXCLUSIVE_BOUNDS) {
		if (typeof converted[exclusive] !== 'boolean') continue;
		if (converted[exclusive] === true && converted[bound] !== undefined) {
			converted[exclusive] = converted[bound];
			delete converted[bound];
		} else {
			delete converted[exclusive];
		}
	}

	if (schema.nullable !== true) return converted;
	if (typeof converted.type !== 'string') {
		return { anyOf: [converted, { type: 'null' }] };
	}
	converted.type = [converted.type, 'null'];
	if (Array.isArray(converted.enum)) converted.enum = [...converted.enum, null];
	return converted;
}

function describeErrors(errors: ErrorObject[], root: string): string[] {
	const failedFormat = new Set(
		errors
			.filter(({ keyword }) => keyword === 'format')
			.map(({ instancePath }) => instancePath),
	);
	const lines = errors
		.filter(
			({ keyword, instancePath }) =>
				keyword !== 'pattern' || !failedFormat.has(instancePath),
		)
		.map((error) => `${root}${error.instancePath} ${describeError(error)}`);

	const shown = lines.slice(0, 10);
	if (lines.length > shown.length) {
		shown.push(`… and ${lines.length - shown.length} more`);
	}
	return shown;
}

function describeError(error: ErrorObject): string {
	const got =
		error.data === null || typeof error.data !== 'object'
			? `, got ${truncate(JSON.stringify(error.data))}`
			: '';

	switch (error.keyword) {
		case 'additionalProperties':
			return `has '${String(error.params.additionalProperty)}', which the schema doesn't allow`;
		case 'enum':
			return `must be one of ${(error.params.allowedValues as unknown[]).map((value) => JSON.stringify(value)).join(', ')}${got}`;
		case 'pattern': {
			const format = (error.parentSchema as Schema | undefined)?.format;
			return `must match the schema's ${typeof format === 'string' ? `${format} ` : ''}pattern${got}`;
		}
		default:
			return `${error.message ?? error.keyword}${got}`;
	}
}

function isSchema(value: unknown): value is Schema {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isJson(contentType: string | null): boolean {
	return (
		contentType !== null &&
		/^application\/([\w.-]+\+)?json\b/i.test(contentType)
	);
}

function templateParams(template: string): string[] {
	return [...template.matchAll(/\{([^}]+)\}/g)].map(([, name]) => name);
}

function templatePattern(template: string): RegExp {
	const source = template
		.split(/(\{[^}]+\})/)
		.map((part) =>
			part.startsWith('{')
				? '([^/]+)'
				: part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
		)
		.join('');
	return new RegExp(`^${source}$`);
}

function truncate(text: string | undefined): string {
	if (text === undefined) return 'undefined';
	return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

import Ajv, { type ErrorObject, type ValidateFunction } from 'ajv';
import addFormats from 'ajv-formats';

import { isRecord } from '@/shared/lib';

import relayOpenApi from './relay-openapi.json';

export type Schema = { [keyword: string]: unknown };
export type Parameter = {
	name: string;
	in: string;
	required?: boolean;
	schema?: Schema;
};
type MediaTypes = Record<string, { schema?: Schema }>;
export type ResponseObject = { content?: MediaTypes };
export type RequestBodyObject = { required?: boolean; content: MediaTypes };
type OperationObject = {
	parameters?: Parameter[];
	requestBody?: RequestBodyObject;
	responses: Record<string, ResponseObject>;
};
type OpenApiDocument = {
	openapi: string;
	paths: Record<string, Record<string, unknown>>;
	components?: { schemas?: Record<string, Schema> };
};

export type Operation = {
	name: string;
	method: string;
	pattern: RegExp;
	pathParams: Parameter[];
	parameters: Parameter[];
	requestBody: RequestBodyObject | undefined;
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

const components = document.components?.schemas ?? {};

const operations: Operation[] = Object.entries(document.paths)
	.flatMap(([template, pathItem]) => {
		const shared = (pathItem.parameters as Parameter[] | undefined) ?? [];
		return METHODS.filter((method) => method in pathItem).map((method) => {
			const operation = pathItem[method] as OperationObject;
			const name = `${method.toUpperCase()} ${template}`;
			const parameters = [...shared, ...(operation.parameters ?? [])];
			parameters.forEach((parameter) => assertReadable(name, parameter));
			const pathParams = templateParams(template).map(
				(param) =>
					parameters.find(
						(parameter) => parameter.in === 'path' && parameter.name === param,
					) ?? { name: param, in: 'path' },
			);
			return {
				name,
				method: method.toUpperCase(),
				pattern: templatePattern(template),
				pathParams,
				parameters,
				requestBody: operation.requestBody,
				responses: operation.responses,
			};
		});
	})
	// A literal segment wins over a parameter: /jobs/dead-letters is not /jobs/{id}.
	.sort((a, b) => a.pathParams.length - b.pathParams.length);

const ajv = new Ajv({ allErrors: true, verbose: true, allowUnionTypes: true });
addFormats(ajv);

const validators = new WeakMap<object, ValidateFunction>();

export function findOperation(
	method: string,
	pathname: string,
): { operation: Operation } | { problem: string } {
	const onPath = operations.filter((operation) =>
		operation.pattern.test(pathname),
	);
	if (onPath.length === 0) {
		return { problem: `Relay publishes no route at ${pathname}` };
	}
	const operation = onPath.find((candidate) => candidate.method === method);
	if (operation === undefined) {
		return {
			problem: `Relay publishes only ${onPath.map(({ name }) => name).join(', ')} here`,
		};
	}
	return { operation };
}

export function pathParamProblems(
	operation: Operation,
	pathname: string,
): string[] {
	const values = operation.pattern.exec(pathname)?.slice(1) ?? [];

	return operation.pathParams.flatMap((parameter, index) =>
		parameterProblems(
			parameter,
			decodeURIComponent(values[index] ?? ''),
			`path parameter ${parameter.name}`,
		),
	);
}

export function parameterProblems(
	parameter: Parameter,
	value: unknown,
	root: string,
): string[] {
	if (parameter.schema === undefined) return [];
	const validate = validatorFor(parameter.schema);
	return validate(value) ? [] : describeErrors(validate.errors ?? [], root);
}

export type QueryForms = { single?: Schema; repeated?: Schema };

// Relay reads a query parameter sent once as one value, and one sent again as an array of them.
export function queryForms(schema: Schema): QueryForms {
	const target = resolveRef(schema);
	const branches = [target.anyOf, target.oneOf].find(Array.isArray) as
		Schema[] | undefined;
	const forms = (branches ?? [target]).map(resolveRef);
	return {
		single: forms.find(
			({ type }) =>
				typeof type === 'string' && type !== 'array' && type !== 'object',
		),
		repeated: forms.find(({ type }) => type === 'array'),
	};
}

export function resolveRef(schema: Schema): Schema {
	if (typeof schema.$ref !== 'string') return schema;

	const name = schema.$ref.replace(/^#\/components\/schemas\//, '');
	const target = components[name];
	if (target === undefined) throw new Error(`Unknown $ref ${schema.$ref}`);
	return target;
}

export function validatorFor(schema: Schema): ValidateFunction {
	const target = resolveRef(schema);
	let validate = validators.get(target);
	if (validate === undefined) {
		validate = ajv.compile(toJsonSchema(target) as Schema);
		validators.set(target, validate);
	}
	return validate;
}

export function describeErrors(errors: ErrorObject[], root: string): string[] {
	const relevant = withoutRuledOutBranches(errors);
	const failedFormat = new Set(
		relevant
			.filter(({ keyword }) => keyword === 'format')
			.map(({ instancePath }) => instancePath),
	);
	const lines = relevant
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

export function violation(heading: string, problems: string[]): string {
	return [heading, ...problems.map((problem) => `    ${problem}`)].join('\n');
}

export function isJson(contentType: string | null): boolean {
	return (
		contentType !== null &&
		/^application\/([\w.-]+\+)?json\b/i.test(contentType)
	);
}

export function truncate(text: string | undefined): string {
	if (text === undefined) return 'undefined';
	return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

// Relay's query schemas are strict, so the check reads every query key as a named parameter.
function assertReadable(operation: string, parameter: Parameter): void {
	if (parameter.in !== 'query') return;
	const { single, repeated } = queryForms(parameter.schema ?? {});
	if (single === undefined && repeated === undefined) {
		throw new Error(
			`${operation} takes a free-form query parameter ${parameter.name}, which the contract check doesn't read.`,
		);
	}
}

// OpenAPI 3.0 schemas are a dialect of JSON Schema draft 4/5: rewrite their own keywords to draft 7.
function toJsonSchema(schema: unknown, resolving: string[] = []): unknown {
	if (!isRecord(schema)) return schema;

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

// A failed oneOf reports every branch; a branch whose own property enum (a type tag) fails isn't the
// one the value meant.
function withoutRuledOutBranches(errors: ErrorObject[]): ErrorObject[] {
	let kept = errors;
	for (const oneOf of errors.filter(({ keyword }) => keyword === 'oneOf')) {
		const prefix = `${oneOf.schemaPath}/`;
		const branchOf = (error: ErrorObject) =>
			error.schemaPath.startsWith(prefix)
				? error.schemaPath.slice(prefix.length).split('/')[0]
				: null;
		const isOwnProperty = ({ instancePath }: ErrorObject) =>
			instancePath.startsWith(`${oneOf.instancePath}/`) &&
			!instancePath.slice(oneOf.instancePath.length + 1).includes('/');

		const ruledOut = new Set(
			errors
				.filter(
					(error) =>
						(error.keyword === 'enum' || error.keyword === 'const') &&
						isOwnProperty(error),
				)
				.map(branchOf)
				.filter((branch) => branch !== null),
		);
		const branches = (oneOf.schema as unknown[]).length;
		if (branches - ruledOut.size !== 1) continue;

		kept = kept.filter((error) => {
			const branch = branchOf(error);
			return error !== oneOf && (branch === null || !ruledOut.has(branch));
		});
	}
	return kept;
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

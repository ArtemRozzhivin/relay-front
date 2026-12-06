import type { ErrorOption } from 'react-hook-form';

import { parseValidationDetails } from './parse-validation-details';

// Typed by shape: inferring the form back through UseFormSetError<T>'s field paths fails.
export type SetFieldError = (
	name: never,
	error: ErrorOption,
	options?: { shouldFocus: boolean },
) => void;

export type ServerFieldName<TSetError extends SetFieldError> =
	Parameters<TSetError>[0];

export type ServerFieldMap<TSetError extends SetFieldError> = Readonly<
	Record<string, ServerFieldName<TSetError>>
>;

type PlaceFieldError = (
	name: string,
	error: ErrorOption,
	options: { shouldFocus: boolean },
) => void;

const hasOwn = (object: object, key: string): boolean =>
	Object.prototype.hasOwnProperty.call(object, key);

function resolveField(
	path: string,
	fieldMap: Readonly<Record<string, string>> | undefined,
): string | null {
	if (!fieldMap) return path;

	let candidate = path;
	for (;;) {
		if (hasOwn(fieldMap, candidate)) return fieldMap[candidate];
		const dot = candidate.lastIndexOf('.');
		if (dot === -1) return null;
		candidate = candidate.slice(0, dot);
	}
}

export function applyServerFieldErrors<TSetError extends SetFieldError>(
	setError: TSetError,
	details: readonly string[] | undefined,
	fieldMap?: ServerFieldMap<TSetError>,
): string[] {
	const { fieldErrors, formErrors } = parseValidationDetails(details);
	const place = setError as unknown as PlaceFieldError;
	const names = fieldMap as Readonly<Record<string, string>> | undefined;
	const unplaced = [...formErrors];
	const placed = new Set<string>();

	for (const { field, message } of fieldErrors) {
		const name = resolveField(field, names);

		if (name === null) {
			unplaced.push(`${field}: ${message}`);
			continue;
		}
		if (placed.has(name)) continue;

		place(
			name,
			{ type: 'server', message },
			{ shouldFocus: placed.size === 0 },
		);
		placed.add(name);
	}

	return unplaced;
}

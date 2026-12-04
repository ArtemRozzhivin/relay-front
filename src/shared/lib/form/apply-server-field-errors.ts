// Type-only: this file sits in the server-safe `@/shared/lib` barrel.
import type { ErrorOption } from 'react-hook-form';

import { parseValidationDetails } from './parse-validation-details';

/**
 * Any form's `setError` (react-hook-form's `UseFormSetError<T>`). Typed by
 * shape so TypeScript infers the form from the function itself: inferring `T`
 * back through `UseFormSetError<T>`'s field paths fails.
 */
export type SetFieldError = (
	name: never,
	error: ErrorOption,
	options?: { shouldFocus: boolean },
) => void;

/** A field name `setError` accepts, e.g. `'email'` or `'skus'`. */
export type ServerFieldName<TSetError extends SetFieldError> =
	Parameters<TSetError>[0];

/**
 * Renames the API's dotted paths to the form's field names, e.g.
 * `{ 'payload.skus': 'skus' }`. A key also covers the paths below it, so
 * `payload.skus.0` lands on `skus` too.
 */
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

	// The exact path first, then each shorter dotted prefix, so a specific
	// entry (`payload.skus.0`) wins over a general one (`payload.skus`).
	let candidate = path;
	for (;;) {
		if (hasOwn(fieldMap, candidate)) return fieldMap[candidate];
		const dot = candidate.lastIndexOf('.');
		if (dot === -1) return null;
		candidate = candidate.slice(0, dot);
	}
}

/**
 * Puts a `400 VALIDATION_FAILED` answer's `details` under the form's fields
 * with react-hook-form's `setError` (X-VAL-01), and hands back what it
 * couldn't place, for the form to show above its submit button.
 *
 * - Each detail is split on its first `": "` (`parseValidationDetails`); a
 *   detail without a field path is form-level.
 * - **Without `fieldMap`** the API's path is the field name (`email`,
 *   `password`). **With `fieldMap`** only the paths it maps are placed; any
 *   other field detail is returned instead, so an error never lands on a field
 *   the form doesn't render.
 * - The first detail for a field wins; later ones for the same field are
 *   dropped. Side effect: one `setError(name, { type: 'server', message })`
 *   per placed field; the first one placed gets the focus.
 *
 * @param setError - The form's `setError` from `useForm`.
 * @param details - `RelayError.details` (`[]` or `undefined` places nothing).
 * @param fieldMap - API path → form field, when the names differ; each value
 *   is checked against the form's fields.
 * @returns The details no field took, as the API wrote them (Zod's English):
 *   show them, or `VALIDATION_ERROR_MESSAGE` ("Some fields aren't valid.")
 *   from `@/shared/config`. `[]` when every detail found its field.
 */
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

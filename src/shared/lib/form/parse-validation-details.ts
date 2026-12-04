/** A `VALIDATION_FAILED` detail that names a field, e.g. `payload.skus`. */
export type ValidationFieldError = {
	field: string;
	message: string;
};

/** `VALIDATION_FAILED` details, split by whether they name a field. */
export type ParsedValidationDetails = {
	fieldErrors: ValidationFieldError[];
	formErrors: string[];
};

const DETAIL_PATH_SEPARATOR = ': ';

// Relay's validation pipe (Nest's StandardSchemaValidationPipe) joins an
// issue's path keys and array indexes with dots (`payload.skus.0`) and adds the
// prefix only when the issue has a path. A prefix with anything else in it,
// such as the space in `Unrecognized key: "extra"`, is part of a message, not a
// field (`docs/relay/api.md` §1, "The envelope").
const FIELD_PATH = /^[\w$-]+(?:\.[\w$-]+)*$/;

/**
 * Splits `VALIDATION_FAILED` details into field errors and form-level
 * messages. Each detail is split on its first `": "`: `"payload.skus: Too big"`
 * becomes field `payload.skus` with message `Too big`. A detail without a field
 * path in front (`"Invalid UUID"`, `"Unrecognized key: \"extra\""`) is a
 * form-level message, kept whole.
 *
 * @param details - `error.details` from the envelope; `undefined` is read as
 *   no details.
 * @returns Field errors in their original order, keyed by the API's dotted
 *   path, and the form-level messages. `applyServerFieldErrors` puts them on a
 *   form.
 */
export function parseValidationDetails(
	details: readonly string[] | undefined,
): ParsedValidationDetails {
	const parsed: ParsedValidationDetails = { fieldErrors: [], formErrors: [] };

	for (const detail of details ?? []) {
		const at = detail.indexOf(DETAIL_PATH_SEPARATOR);
		const field = at === -1 ? '' : detail.slice(0, at);

		if (FIELD_PATH.test(field)) {
			parsed.fieldErrors.push({
				field,
				message: detail.slice(at + DETAIL_PATH_SEPARATOR.length),
			});
		} else {
			parsed.formErrors.push(detail);
		}
	}

	return parsed;
}

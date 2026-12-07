export type ValidationFieldError = {
	field: string;
	message: string;
};

export type ParsedValidationDetails = {
	fieldErrors: ValidationFieldError[];
	formErrors: string[];
};

const DETAIL_PATH_SEPARATOR = ': ';

// A prefix with anything else in it, like the space in `Unrecognized key: "extra"`, is part of the message.
const FIELD_PATH = /^[\w$-]+(?:\.[\w$-]+)*$/;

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

/**
 * Relay's envelopes and list page, as `docs/relay/api.md` §1 defines them.
 * Every answer but a `204` and the health routes is one of the two envelopes.
 */

/** A success: the payload sits in `data`; there is no `message` and no `meta`. */
export type ApiSuccessResponse<TData> = {
	success: true;
	data: TData;
	requestId: string;
};

/**
 * The `error` of a failure. Branch on `code`, never on `message`. `details`
 * comes only with `VALIDATION_FAILED`: one `"<field.path>: <message>"` or
 * `"<message>"` string per problem.
 */
export type ApiError = {
	code: string;
	message: string;
	details?: string[];
};

/** A failure: `requestId` sits beside `error`, not inside it. */
export type ApiErrorResponse = {
	success: false;
	error: ApiError;
	requestId: string;
};

/**
 * One page of a list. Pass `nextCursor` back as `cursor` for the next page;
 * `null` marks the last one. There is no total, offset or page number.
 */
export type Page<TItem> = {
	items: TItem[];
	nextCursor: string | null;
};

export const RELAY_ERROR_KINDS = [
	'api',
	'network',
	'unknown',
	'aborted',
] as const;

export type RelayErrorKind = (typeof RELAY_ERROR_KINDS)[number];

export type RelayError = {
	kind: RelayErrorKind;
	status: number | null;
	code: string;
	message: string;
	details: string[];
	requestId: string | null;
	retryAfterSeconds: number | null;
	receivedAt: number | null;
	isCap: boolean;
};

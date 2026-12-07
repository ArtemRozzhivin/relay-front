export type RelayErrorKind = 'api' | 'network' | 'unknown';

export type RelayError = {
	kind: RelayErrorKind;
	status: number | null;
	code: string;
	message: string;
	details: string[];
	requestId: string | null;
	retryAfterSeconds: number | null;
	isCap: boolean;
};

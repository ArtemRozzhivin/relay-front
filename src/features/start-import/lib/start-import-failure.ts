import {
	API_ERROR_CODES,
	NETWORK_ERROR_MESSAGE,
	rateLimitMessage,
	referenceErrorMessage,
	resolveErrorCopy,
} from '@/shared/config';
import type { RelayError } from '@/shared/types';

import type { UploadFailure } from '../api/upload-to-presigned-post';
import { uploadFailureMessage } from './upload-failure-message';

export type StartImportFailure =
	| { step: 'slip'; error: RelayError }
	| { step: 'upload'; error: UploadFailure }
	| { step: 'submit'; error: RelayError };

// Refused before the work started, so the same body and key can go again once the cap or wait is over.
const RESENDABLE_REFUSALS: ReadonlySet<string> = new Set([
	API_ERROR_CODES.TOO_MANY_RUNNING_PIPELINES,
	API_ERROR_CODES.TOO_MANY_UNFINISHED_JOBS,
	API_ERROR_CODES.TOO_MANY_REQUESTS,
]);

// Anything but an API refusal may have started the work: only the same key may be sent again.
export function isAmbiguousSubmitFailure(error: RelayError): boolean {
	return error.kind !== 'api' || (error.status ?? 0) >= 500;
}

export function canResendSubmit(error: RelayError): boolean {
	return isAmbiguousSubmitFailure(error) || RESENDABLE_REFUSALS.has(error.code);
}

export function startImportFailureMessage(
	failure: StartImportFailure,
): string | null {
	switch (failure.step) {
		case 'slip':
			return slipFailureMessage(failure.error);
		case 'upload':
			return uploadFailureMessage(failure.error);
		case 'submit':
			return submitFailureMessage(failure.error);
	}
}

function slipFailureMessage(error: RelayError): string {
	if (error.code === API_ERROR_CODES.TOO_MANY_UPLOADS) {
		return resolveErrorCopy(error.code);
	}
	return sharedFailureMessage(error);
}

function submitFailureMessage(error: RelayError): string {
	switch (error.code) {
		case API_ERROR_CODES.UPLOAD_NOT_FOUND:
		case API_ERROR_CODES.TOO_MANY_RUNNING_PIPELINES:
		case API_ERROR_CODES.IDEMPOTENCY_KEY_REUSED:
			return resolveErrorCopy(error.code);
		case API_ERROR_CODES.TOO_MANY_UNFINISHED_JOBS:
			return resolveErrorCopy(error.code, { message: error.message });
		default:
			return sharedFailureMessage(error);
	}
}

function sharedFailureMessage(error: RelayError): string {
	if (error.code === API_ERROR_CODES.TOO_MANY_REQUESTS) {
		return rateLimitMessage(error.retryAfterSeconds);
	}
	if (
		error.kind === 'network' ||
		error.code === API_ERROR_CODES.SERVICE_UNAVAILABLE
	) {
		return NETWORK_ERROR_MESSAGE;
	}
	return referenceErrorMessage(error.requestId);
}

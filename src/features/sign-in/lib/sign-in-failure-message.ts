import { getErrorMessage } from '@/shared/api';
import {
	API_ERROR_CODES,
	referenceErrorMessage,
	VALIDATION_ERROR_MESSAGE,
} from '@/shared/config';
import type { RelayError } from '@/shared/types';

const CODES_WITH_OWN_COPY: readonly string[] = [
	API_ERROR_CODES.INVALID_CREDENTIALS,
	API_ERROR_CODES.TOO_MANY_REQUESTS,
	API_ERROR_CODES.SERVICE_UNAVAILABLE,
];

// Any other code gets the generic copy: FORBIDDEN's own copy is about a page, not a form.
export function signInFailureMessage(error: RelayError): string {
	if (error.kind === 'network' || CODES_WITH_OWN_COPY.includes(error.code)) {
		return getErrorMessage(error);
	}
	if (error.code === API_ERROR_CODES.VALIDATION_FAILED) {
		return VALIDATION_ERROR_MESSAGE;
	}
	return referenceErrorMessage(error.requestId);
}

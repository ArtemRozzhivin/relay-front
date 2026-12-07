import { getErrorMessage } from '@/shared/api';
import {
	API_ERROR_CODES,
	referenceErrorMessage,
	VALIDATION_ERROR_MESSAGE,
} from '@/shared/config';
import type { RelayError } from '@/shared/types';

const CODES_WITH_OWN_COPY: readonly string[] = [
	API_ERROR_CODES.EMAIL_ALREADY_REGISTERED,
	API_ERROR_CODES.TOO_MANY_REQUESTS,
];

// null for no answer: fetchErrorToastMiddleware has already toasted it.
export function registerFailureMessage(error: RelayError): string | null {
	if (error.kind === 'network') return null;
	if (CODES_WITH_OWN_COPY.includes(error.code)) return getErrorMessage(error);
	if (error.code === API_ERROR_CODES.VALIDATION_FAILED) {
		return VALIDATION_ERROR_MESSAGE;
	}
	return referenceErrorMessage(error.requestId);
}

import type { RelayError } from '@/shared/types';

import {
	applyServerFieldErrors,
	type ServerFieldMap,
	type SetFieldError,
} from './apply-server-field-errors';

export function applyValidationFailure<TSetError extends SetFieldError>(
	setError: TSetError,
	error: Pick<RelayError, 'message' | 'details'>,
	fieldMap?: ServerFieldMap<TSetError>,
): string | null {
	const unplaced = applyServerFieldErrors(setError, error.details, fieldMap);
	if (unplaced.length > 0) return unplaced.join(' ');
	return error.details.length === 0 ? error.message : null;
}

export function applyRateLimitFailure(
	error: Pick<RelayError, 'message' | 'retryAfterSeconds'>,
	startWait: (seconds: number) => void,
): string | null {
	if (error.retryAfterSeconds === null || error.retryAfterSeconds <= 0) {
		return error.message;
	}
	startWait(error.retryAfterSeconds);
	return null;
}

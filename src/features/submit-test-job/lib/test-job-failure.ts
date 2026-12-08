import { getErrorMessage } from '@/shared/api';
import { HTTP_STATUS_CODES } from '@/shared/config';
import type { RelayError } from '@/shared/types';

import { SUBMIT_TEST_JOB_COPY } from '../config';

// No answer, or a server failure: the job may exist, so only the same key may be sent again.
export function isAmbiguousFailure(error: RelayError): boolean {
	return (
		error.kind !== 'api' ||
		(error.status ?? 0) >= HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR
	);
}

export function testJobFailureMessage(
	error: RelayError,
	{ canResend }: { canResend: boolean },
): string {
	const message = getErrorMessage(error);
	return canResend && isAmbiguousFailure(error)
		? `${message} ${SUBMIT_TEST_JOB_COPY.mayHaveStarted}`
		: message;
}

import { getErrorMessage, isOutcomeUnknown } from '@/shared/api';
import type { RelayError } from '@/shared/types';

import { SUBMIT_TEST_JOB_COPY } from '../config';

export function testJobFailureMessage(
	error: RelayError,
	{ canResend }: { canResend: boolean },
): string {
	const message = getErrorMessage(error);
	return canResend && isOutcomeUnknown(error)
		? `${message} ${SUBMIT_TEST_JOB_COPY.mayHaveStarted}`
		: message;
}

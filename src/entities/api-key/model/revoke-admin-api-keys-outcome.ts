import { HTTP_STATUS_CODES } from '@/shared/config';
import type { RelayError } from '@/shared/types';

// Only the API's own refusal below 500 is known to come before the revoke; anything else may follow it.
export const isRevokeOutcomeUnknown = (error: RelayError): boolean =>
	error.kind !== 'api' ||
	(error.status ?? 0) >= HTTP_STATUS_CODES.INTERNAL_SERVER_ERROR;

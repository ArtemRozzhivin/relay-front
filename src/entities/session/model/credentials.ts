import type { UseFormSetError } from 'react-hook-form';
import * as z from 'zod';

import { API_ERROR_CODES, VALIDATION_ERROR_MESSAGE } from '@/shared/config';
import {
	applyServerFieldErrors,
	emailSchema,
	passwordSchema,
} from '@/shared/lib';
import type { RelayError } from '@/shared/types';

export const credentialsSchema = z.object({
	email: emailSchema,
	password: passwordSchema,
});

export type Credentials = z.infer<typeof credentialsSchema>;

export const credentialsDefaultValues: Credentials = {
	email: '',
	password: '',
};

// Any other path the API names has no field on screen, so it falls to the form-level message.
const CREDENTIALS_FIELDS = { email: 'email', password: 'password' } as const;

export type CredentialsFailureHandlers = {
	setError: UseFormSetError<Credentials>;
	startWait: (seconds: number) => void;
	otherwise: (error: RelayError) => string | null;
};

// The failures both credential forms show alike; `otherwise` words the rest.
export function credentialsFailureMessage(
	error: RelayError,
	{ setError, startWait, otherwise }: CredentialsFailureHandlers,
): string | null {
	if (
		error.code === API_ERROR_CODES.TOO_MANY_REQUESTS &&
		error.retryAfterSeconds
	) {
		startWait(error.retryAfterSeconds);
		return null;
	}
	if (error.code === API_ERROR_CODES.VALIDATION_FAILED) {
		const unplaced = applyServerFieldErrors(
			setError,
			error.details,
			CREDENTIALS_FIELDS,
		);
		return unplaced.length > 0 || error.details.length === 0
			? VALIDATION_ERROR_MESSAGE
			: null;
	}
	return otherwise(error);
}

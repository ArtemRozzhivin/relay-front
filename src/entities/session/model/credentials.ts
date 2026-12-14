import type { UseFormSetError } from 'react-hook-form';
import * as z from 'zod';

import { API_ERROR_CODES } from '@/shared/config';
import {
	applyRateLimitFailure,
	applyValidationFailure,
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
	switch (error.code) {
		case API_ERROR_CODES.TOO_MANY_REQUESTS:
			return applyRateLimitFailure(error, startWait);
		case API_ERROR_CODES.VALIDATION_FAILED:
			return applyValidationFailure(setError, error, CREDENTIALS_FIELDS);
	}
	return otherwise(error);
}

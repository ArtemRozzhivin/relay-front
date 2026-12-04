import { z } from 'zod';

/** The API refuses a shorter password (`relay-api/src/auth/auth.schema.ts:4, 12`). */
export const PASSWORD_MIN_LENGTH = 8;

/**
 * A password for sign-in and register: at least 8 characters, no maximum,
 * never trimmed (a space is part of a password). Mirrors the API's own rule,
 * so a short one never costs a request against the sign-in limit.
 */
export const passwordSchema = z
	.string()
	.min(1, 'Enter your password.')
	.min(
		PASSWORD_MIN_LENGTH,
		`Passwords have at least ${PASSWORD_MIN_LENGTH} characters.`,
	);

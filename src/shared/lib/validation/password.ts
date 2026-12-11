import * as z from 'zod';

export const PASSWORD_MIN_LENGTH = 8;

// Never trimmed: a space is part of a password.
export const passwordSchema = z
	.string()
	.min(1, 'Enter your password.')
	.min(
		PASSWORD_MIN_LENGTH,
		`Passwords have at least ${PASSWORD_MIN_LENGTH} characters.`,
	);

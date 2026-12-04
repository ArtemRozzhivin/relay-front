import { z } from 'zod';

/**
 * An email address as the Relay API should receive it: trimmed and
 * lower-cased **before** it is checked and sent. The API stores and compares
 * emails exactly as sent (`relay-api/src/auth/auth.service.ts:23`), so
 * `Bob@x.com` and `bob@x.com` would be two accounts (M6). Its own check is
 * Zod's `z.email()` (`relay-api/src/auth/auth.schema.ts:4, 11`), the same as
 * here.
 */
export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.min(1, 'Enter your email address.')
	.pipe(z.email('Enter a valid email address.'));

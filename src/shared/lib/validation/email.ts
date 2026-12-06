import { z } from 'zod';

// The API compares emails as sent, so Bob@x.com and bob@x.com would be two accounts.
export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.min(1, 'Enter your email address.')
	.pipe(z.email('Enter a valid email address.'));

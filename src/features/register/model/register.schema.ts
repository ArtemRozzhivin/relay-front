import * as z from 'zod';

import { emailSchema, passwordSchema } from '@/shared/lib';

export const registerSchema = z.object({
	email: emailSchema,
	password: passwordSchema,
});

export type RegisterValues = z.infer<typeof registerSchema>;

export const registerDefaultValues: RegisterValues = {
	email: '',
	password: '',
};

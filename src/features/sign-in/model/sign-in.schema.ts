import * as z from 'zod';

import { emailSchema, passwordSchema } from '@/shared/lib';

export const signInSchema = z.object({
	email: emailSchema,
	password: passwordSchema,
});

export type SignInValues = z.infer<typeof signInSchema>;

export const signInDefaultValues: SignInValues = {
	email: '',
	password: '',
};

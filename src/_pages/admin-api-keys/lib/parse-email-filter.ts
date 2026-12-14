import { emailSchema } from '@/shared/lib';

export type EmailFilter =
	| { kind: 'none' }
	| { kind: 'valid'; email: string }
	| { kind: 'invalid'; message: string };

export function parseEmailFilter(text: string | null): EmailFilter {
	if (text === null || text.trim() === '') return { kind: 'none' };

	const parsed = emailSchema.safeParse(text);
	return parsed.success
		? { kind: 'valid', email: parsed.data }
		: {
				kind: 'invalid',
				message: parsed.error.issues[0]?.message ?? parsed.error.message,
			};
}

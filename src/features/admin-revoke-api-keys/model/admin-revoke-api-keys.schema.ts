import * as z from 'zod';

import { ADMIN_REVOKE_COPY, EVERY_ACCOUNT_PHRASE } from '../config';

export function isEveryAccountPhrase(value: string): boolean {
	return value.trim() === EVERY_ACCOUNT_PHRASE;
}

const accountConfirmSchema = z.object({ phrase: z.string() });

const everyAccountConfirmSchema = z.object({
	phrase: z
		.string()
		.refine(isEveryAccountPhrase, ADMIN_REVOKE_COPY.phraseMismatch),
});

export function adminRevokeApiKeysSchema(requiresPhrase: boolean) {
	return requiresPhrase ? everyAccountConfirmSchema : accountConfirmSchema;
}

export type AdminRevokeApiKeysValues = z.infer<typeof accountConfirmSchema>;

export const adminRevokeApiKeysDefaultValues: AdminRevokeApiKeysValues = {
	phrase: '',
};

import * as z from 'zod';

import { API_KEY_NAME_MAX_LENGTH, API_KEY_SCOPES } from '@/entities/api-key';

export const createApiKeySchema = z.object({
	name: z
		.string()
		.trim()
		.min(1, 'Enter a name.')
		.max(
			API_KEY_NAME_MAX_LENGTH,
			`Use ${API_KEY_NAME_MAX_LENGTH} characters or fewer.`,
		),
	scopes: z.array(z.enum(API_KEY_SCOPES)).min(1, 'Choose at least one scope.'),
});

export type CreateApiKeyValues = z.infer<typeof createApiKeySchema>;

export const createApiKeyDefaultValues: CreateApiKeyValues = {
	name: '',
	scopes: [],
};

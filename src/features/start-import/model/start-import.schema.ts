import { z } from 'zod';

// TODO(generated): the form's fields, with the API's own limits (docs/relay/api.md) and our copy; reuse emailSchema / passwordSchema from @/shared/lib.
export const startImportSchema = z.object({
	name: z.string().trim().min(1, 'Enter a name.'),
});

export type StartImportValues = z.infer<typeof startImportSchema>;

export const startImportDefaultValues: StartImportValues = {
	name: '',
};

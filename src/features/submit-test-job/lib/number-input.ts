import * as z from 'zod';

import type { NumberRange } from '../config';

type NumberInputRule = NumberRange & {
	integer: boolean;
	message: string;
};

// Inputs hold strings; an empty one must fail here, because Number('') is 0.
export function numberInput({ min, max, integer, message }: NumberInputRule) {
	const ranged = z.coerce
		.number<string>({ error: message })
		.min(min, { error: message })
		.max(max, { error: message });

	return z
		.string()
		.trim()
		.min(1, { error: message })
		.pipe(integer ? ranged.int({ error: message }) : ranged);
}

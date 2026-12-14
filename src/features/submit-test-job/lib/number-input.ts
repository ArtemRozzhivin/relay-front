import * as z from 'zod';

import type { NumberRange } from '../config';

type NumberInputRule = NumberRange & {
	integer: boolean;
	message: string;
};

// A comma-decimal keypad (iOS in a comma locale) offers "," and no ".".
const withDecimalPoint = (value: string): string =>
	value.split(',').length === 2 && !value.includes('.')
		? value.replace(',', '.')
		: value;

// Inputs hold strings; an empty one must fail here, because Number('') is 0.
export function numberInput({ min, max, integer, message }: NumberInputRule) {
	const ranged = z.coerce
		.number<string>({ error: message })
		.min(min, { error: message })
		.max(max, { error: message });
	const text = z.string().trim().min(1, { error: message });

	return integer
		? text.pipe(ranged.int({ error: message }))
		: text.transform(withDecimalPoint).pipe(ranged);
}

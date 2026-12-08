import { describe, expect, it } from 'vitest';

import { isSameRequest } from './is-same-request';

describe('isSameRequest', () => {
	const charge = {
		type: 'CHARGE',
		payload: { amountCents: 1999, reference: 'order-1', delayMs: 0 },
		maxAttempts: 5,
	} as const;

	it('WHEN nothing was sent before THEN it is a new request', () => {
		expect(isSameRequest(null, charge)).toBe(false);
	});

	it('WHEN the bodies are equal THEN it is the same request', () => {
		expect(
			isSameRequest(charge, { ...charge, payload: { ...charge.payload } }),
		).toBe(true);
	});

	it('WHEN one value differs THEN it is a new request', () => {
		expect(
			isSameRequest(charge, {
				...charge,
				payload: { ...charge.payload, delayMs: 1 },
			}),
		).toBe(false);
	});
});

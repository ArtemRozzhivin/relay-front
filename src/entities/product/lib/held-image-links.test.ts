import { describe, expect, it } from 'vitest';

import { createHeldImageLinks } from './held-image-links';

const OBJECT = 'https://bucket.s3.eu-central-1.amazonaws.com/products/u/p';
const link = (path: string, signature: string) =>
	`${OBJECT}/${path}.webp?X-Amz-Signature=${signature}`;

describe('createHeldImageLinks', () => {
	it('WHEN a link is held THEN any link to the same path finds it, and another path finds nothing', () => {
		const held = createHeldImageLinks(10);

		held.hold(link('a', 'first'));

		expect(held.get(link('a', 'second'))).toBe(link('a', 'first'));
		expect(held.get(link('b', 'first'))).toBeUndefined();
	});

	it('WHEN a newer link to the same path is held THEN it replaces the older one', () => {
		const held = createHeldImageLinks(10);

		held.hold(link('a', 'first'));
		held.hold(link('a', 'second'));

		expect(held.get(link('a', 'third'))).toBe(link('a', 'second'));
	});

	it('WHEN more paths are held than the bound THEN the one held longest without a new load is forgotten', () => {
		const held = createHeldImageLinks(2);

		held.hold(link('a', 'first'));
		held.hold(link('b', 'first'));
		held.hold(link('a', 'first'));
		held.hold(link('c', 'first'));

		expect(held.get(link('a', 'x'))).toBe(link('a', 'first'));
		expect(held.get(link('b', 'x'))).toBeUndefined();
		expect(held.get(link('c', 'x'))).toBe(link('c', 'first'));
	});

	it('WHEN the held link is dropped THEN its path finds nothing, and dropping another link to it changes nothing', () => {
		const held = createHeldImageLinks(10);
		held.hold(link('a', 'first'));

		held.drop(link('a', 'other'));
		expect(held.get(link('a', 'x'))).toBe(link('a', 'first'));

		held.drop(link('a', 'first'));
		expect(held.get(link('a', 'x'))).toBeUndefined();
	});
});

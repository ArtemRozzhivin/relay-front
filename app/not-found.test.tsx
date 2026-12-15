import { describe, expect, it } from 'vitest';

import { NotFoundPage } from '@/_pages/not-found';

import NotFound from './not-found';

describe('root not-found', () => {
	it('WHEN an address matches no route, or a page calls notFound() THEN the not-found page renders', () => {
		const element = NotFound();

		expect(element.type).toBe(NotFoundPage);
	});
});

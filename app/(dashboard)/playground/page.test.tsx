import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import Page from './page';

const flags = vi.hoisted(() => ({ testJobTypes: true }));

vi.mock('@/shared/config', async (importOriginal) => ({
	...(await importOriginal<typeof import('@/shared/config')>()),
	get TEST_JOB_TYPES_ENABLED() {
		return flags.testJobTypes;
	},
}));

afterEach(() => {
	flags.testJobTypes = true;
});

describe('/playground route', () => {
	it('WHEN test job types are on THEN the playground renders', () => {
		renderWithProviders(<Page />, { preloadedState: signedInState() });

		expect(
			screen.getByRole('heading', { level: 1, name: 'Playground' }),
		).toBeInTheDocument();
	});

	it("WHEN test job types are off THEN the route throws Next's not-found", () => {
		flags.testJobTypes = false;

		expect(() => Page()).toThrow(
			expect.objectContaining({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }),
		);
	});
});

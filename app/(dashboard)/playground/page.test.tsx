import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PAGE_TITLES } from '@/shared/config';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import Page from './page';

async function freshRouteFile(): Promise<typeof import('./page')> {
	vi.resetModules();
	return import('./page');
}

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

	it('WHEN test job types are on THEN the tab is titled Playground', async () => {
		const { metadata } = await freshRouteFile();

		expect(metadata.title).toBe(PAGE_TITLES.PLAYGROUND);
	});

	it("WHEN test job types are off THEN the tab takes the 404's title", async () => {
		flags.testJobTypes = false;

		const { metadata } = await freshRouteFile();

		expect(metadata.title).toBe(PAGE_TITLES.NOT_FOUND);
	});

	it("WHEN test job types are off THEN the route throws Next's not-found", () => {
		flags.testJobTypes = false;

		expect(() => Page()).toThrow(
			expect.objectContaining({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }),
		);
	});
});

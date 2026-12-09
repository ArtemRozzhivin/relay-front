import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { PlaygroundPage } from './playground';

describe('PlaygroundPage', () => {
	it('WHEN opened THEN the title, the shared-queue note and both test-job forms show', () => {
		renderWithProviders(<PlaygroundPage />, {
			preloadedState: signedInState(),
		});

		expect(
			screen.getByRole('heading', { level: 1, name: 'Playground' }),
		).toBeInTheDocument();
		expect(
			screen.getByRole('region', {
				name: 'Test jobs share the queue with real work',
			}),
		).toHaveTextContent(
			'Mock jobs and charges wait in the same queue, for the same workers, as imports, image batches and pipeline summaries.',
		);
		expect(
			screen.getByRole('region', { name: 'Mock job' }),
		).toBeInTheDocument();
		expect(screen.getByRole('region', { name: 'Charge' })).toBeInTheDocument();
		expect(
			screen.getByRole('button', { name: 'Submit mock job' }),
		).toBeEnabled();
		expect(screen.getByRole('button', { name: 'Submit charge' })).toBeEnabled();
	});
});

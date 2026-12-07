import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { job } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { AttemptsLabel } from './attempts-label';

describe('AttemptsLabel', () => {
	it('WHEN a job has used 2 of its 5 attempts THEN it reads "2 of 5" (X-ATT-01, JOBS-02)', () => {
		renderWithProviders(
			<AttemptsLabel job={job({ attempts: 2, maxAttempts: 5 })} />,
		);

		expect(screen.getByText('2 of 5')).toBeInTheDocument();
	});

	it('WHEN attempts exceed maxAttempts after a crashed worker THEN it reads "{maxAttempts} of {maxAttempts}" (X-ATT-01)', () => {
		renderWithProviders(
			<AttemptsLabel job={job({ attempts: 7, maxAttempts: 5 })} />,
		);

		expect(screen.getByText('5 of 5')).toBeInTheDocument();
	});
});

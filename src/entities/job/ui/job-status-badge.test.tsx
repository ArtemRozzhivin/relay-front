import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { job, jobError } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import type { JobStatus } from '../model/job-status';
import { JobStatusBadge } from './job-status-badge';

function badge(): HTMLElement {
	const element = document.querySelector<HTMLElement>('[data-slot="badge"]');
	if (element === null) throw new Error('no badge rendered');
	return element;
}

describe('JobStatusBadge', () => {
	it.each<[JobStatus, string, string]>([
		['QUEUED', 'Waiting', 'waiting'],
		['RUNNING', 'Running', 'running'],
		['SUCCEEDED', 'Done', 'done'],
		['DEAD_LETTERED', 'Failed', 'failed'],
		['CANCELLED', 'Cancelled', 'cancelled'],
	])(
		'WHEN the status is %s THEN the badge reads %s in the %s tone (X-BADGE-01)',
		(status, label, tone) => {
			renderWithProviders(<JobStatusBadge job={job({ status })} />);

			expect(badge()).toHaveTextContent(label);
			expect(badge()).toHaveAttribute('data-tone', tone);
		},
	);

	it('WHEN a QUEUED job carries ATTEMPT_FAILED THEN it reads Retrying with "Attempt {n} failed: {message}" (X-BADGE-01, JOBS-02)', () => {
		renderWithProviders(
			<JobStatusBadge
				job={job({
					status: 'QUEUED',
					attempts: 2,
					error: jobError('ATTEMPT_FAILED', { attempt: 2 }),
				})}
			/>,
		);

		expect(badge()).toHaveTextContent('Retrying');
		expect(badge()).toHaveAttribute('data-tone', 'retrying');
		expect(screen.getByText('Attempt 2 failed: Timed out')).toBeInTheDocument();
	});

	it('WHEN showDetail is off THEN a Retrying badge shows no failure line', () => {
		renderWithProviders(
			<JobStatusBadge
				showDetail={false}
				job={job({
					status: 'QUEUED',
					attempts: 1,
					error: jobError('ATTEMPT_FAILED'),
				})}
			/>,
		);

		expect(badge()).toHaveTextContent('Retrying');
		expect(screen.queryByText(/failed:/)).not.toBeInTheDocument();
	});

	it('WHEN the next attempt runs while ATTEMPT_FAILED persists THEN Running adds "Attempt {attempts} of {maxAttempts}", clamped (X-BADGE-01, X-ATT-01)', () => {
		renderWithProviders(
			<JobStatusBadge
				job={job({
					status: 'RUNNING',
					attempts: 4,
					maxAttempts: 3,
					error: jobError('ATTEMPT_FAILED', { attempt: 2 }),
				})}
			/>,
		);

		expect(badge()).toHaveTextContent('Running');
		expect(screen.getByText('Attempt 3 of 3')).toBeInTheDocument();
	});

	it('WHEN a running job has a cancel request THEN it reads Stopping… (X-BADGE-01, JOBS-02)', () => {
		renderWithProviders(
			<JobStatusBadge
				job={job({ status: 'RUNNING', cancelRequested: true })}
			/>,
		);

		expect(badge()).toHaveTextContent('Stopping…');
		expect(badge()).not.toHaveTextContent('Running');
	});

	it('WHEN a CANCELLED job still carries an old ATTEMPT_FAILED THEN it reads Cancelled with no failure text (JOB-16)', () => {
		renderWithProviders(
			<JobStatusBadge
				job={job({
					status: 'CANCELLED',
					attempts: 1,
					error: jobError('ATTEMPT_FAILED'),
				})}
			/>,
		);

		expect(badge()).toHaveTextContent('Cancelled');
		expect(badge()).toHaveAttribute('data-tone', 'cancelled');
		expect(screen.queryByText(/failed/i)).not.toBeInTheDocument();
		expect(screen.queryByText('Retrying')).not.toBeInTheDocument();
	});

	it('WHEN the API sends a status this build doesn’t know THEN it shows as named, in the neutral tone', () => {
		const future = { ...job(), status: 'PAUSED' as JobStatus };

		renderWithProviders(<JobStatusBadge job={future} />);

		expect(badge()).toHaveTextContent('PAUSED');
		expect(badge()).toHaveAttribute('data-tone', 'neutral');
	});
});

import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { job, jobError } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { JobStatusAnnouncer } from './job-status-announcer';

describe('JobStatusAnnouncer', () => {
	it('WHEN only the attempt count changes THEN nothing is announced; WHEN a failed attempt turns it to Retrying THEN "Job status: Retrying" is', () => {
		const running = job({ status: 'RUNNING', attempts: 1 });
		const { rerender } = renderWithProviders(
			<JobStatusAnnouncer job={running} />,
		);

		rerender(<JobStatusAnnouncer job={{ ...running, attempts: 2 }} />);
		expect(screen.getByRole('status')).toBeEmptyDOMElement();

		rerender(
			<JobStatusAnnouncer
				job={{
					...running,
					status: 'QUEUED',
					attempts: 2,
					error: jobError('ATTEMPT_FAILED', { attempt: 2 }),
				}}
			/>,
		);
		expect(screen.getByRole('status')).toHaveTextContent(
			'Job status: Retrying',
		);
	});
});

import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { job } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { JobProgressBar } from './job-progress-bar';

describe('JobProgressBar', () => {
	it('WHEN there is no progress report yet THEN nothing is rendered (X-PROG-01)', () => {
		const { container } = renderWithProviders(
			<JobProgressBar
				job={job({ type: 'ai.enrich', status: 'RUNNING', progress: null })}
			/>,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it('WHEN a job reports a total THEN a determinate bar of processed / total (X-PROG-01, JOBS-02)', () => {
		renderWithProviders(
			<JobProgressBar
				job={job({
					type: 'MOCK',
					status: 'RUNNING',
					progress: { processed: 1, total: 4 },
				})}
			/>,
		);

		const bar = screen.getByRole('progressbar', { name: 'Progress' });
		expect(bar).toHaveAttribute('aria-valuenow', '25');
		expect(bar).toHaveAttribute('aria-valuetext', '1 of 4');
		expect(screen.getByText('1 of 4')).toBeInTheDocument();
	});

	it('WHEN a RUNNING import reports no total THEN an indeterminate bar and "{processed} rows read", with no total (X-PROG-01)', () => {
		renderWithProviders(
			<JobProgressBar
				job={job({
					type: 'import.csv',
					status: 'RUNNING',
					progress: { processed: 1500 },
				})}
			/>,
		);

		const bar = screen.getByRole('progressbar', { name: 'Progress' });
		expect(bar).not.toHaveAttribute('aria-valuenow');
		expect(bar).toHaveAttribute('data-state', 'indeterminate');
		expect(screen.getByText('1,500 rows read')).toBeInTheDocument();
		expect(screen.queryByText(/ of /)).not.toBeInTheDocument();
	});

	it('WHEN a cancelled import kept its progress THEN "Stopped at {processed} rows read" with no moving bar (JOB-16)', () => {
		renderWithProviders(
			<JobProgressBar
				job={job({
					type: 'import.csv',
					status: 'CANCELLED',
					progress: { processed: 3200 },
				})}
			/>,
		);

		expect(screen.getByText('Stopped at 3,200 rows read')).toBeInTheDocument();
		expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
	});

	it('WHEN the handler sent a progress message THEN it is shown under the bar', () => {
		renderWithProviders(
			<JobProgressBar
				job={job({
					type: 'image.process',
					status: 'RUNNING',
					progress: { processed: 2, total: 50, message: 'Downloading images' },
				})}
			/>,
		);

		expect(screen.getByText('Downloading images')).toBeInTheDocument();
	});
});

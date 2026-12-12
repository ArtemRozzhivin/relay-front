import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { job, jobError } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import {
	DEAD_LETTER_REASON_LABELS,
	DEAD_LETTER_REASON_MEANINGS,
	IMPORT_MOSTLY_INVALID_HINT,
} from '../config';
import type {
	DeadLetterErrorCode,
	JobErrorCode,
} from '../model/job-error-code';
import { JobErrorMessage } from './job-error-message';

const RAW_MESSAGE = 'Cannot read properties of undefined (reading "x")';

describe('JobErrorMessage', () => {
	it('WHEN a CANCELLED job still carries an old ATTEMPT_FAILED THEN no failure text is shown (JOB-16)', () => {
		const { container } = renderWithProviders(
			<JobErrorMessage
				job={job({
					status: 'CANCELLED',
					attempts: 1,
					error: jobError('ATTEMPT_FAILED'),
				})}
			/>,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it('WHEN a QUEUED job carries ATTEMPT_FAILED THEN "Attempt {n} failed: {message}" (JOB-03)', () => {
		renderWithProviders(
			<JobErrorMessage
				job={job({
					status: 'QUEUED',
					attempts: 1,
					error: jobError('ATTEMPT_FAILED', {
						attempt: 1,
						message:
							'3 of 50 images could not be downloaded this time (Timed out)',
					}),
				})}
			/>,
		);

		expect(
			screen.getByText(
				'Attempt 1 failed: 3 of 50 images could not be downloaded this time (Timed out)',
			),
		).toBeInTheDocument();
	});

	it.each<[DeadLetterErrorCode, string]>([
		['TERMINAL_FAILURE', 'The file has no sku, price column'],
		[
			'ATTEMPTS_EXHAUSTED',
			'A service the job calls is busy; retry after 60000 ms',
		],
		['DELIVERY_ABANDONED', 'job stalled more than allowable limit'],
	])(
		'WHEN a job failed with %s THEN its reason, its meaning and error.message as is (JOB-03)',
		(code, message) => {
			renderWithProviders(
				<JobErrorMessage
					job={job({
						type: 'import.csv',
						status: 'DEAD_LETTERED',
						error: jobError(code, { message }),
					})}
				/>,
			);

			expect(
				screen.getByText(DEAD_LETTER_REASON_LABELS[code]),
			).toBeInTheDocument();
			expect(
				screen.getByText(DEAD_LETTER_REASON_MEANINGS[code]),
			).toBeInTheDocument();
			expect(screen.getByText(message)).toBeInTheDocument();
			expect(
				screen.queryByText(IMPORT_MOSTLY_INVALID_HINT),
			).not.toBeInTheDocument();
		},
	);

	it('WHEN workers kept dying THEN the meaning says part of the work may be done (JOB-03)', () => {
		renderWithProviders(
			<JobErrorMessage
				job={job({
					status: 'DEAD_LETTERED',
					error: jobError('DELIVERY_ABANDONED'),
				})}
			/>,
		);

		expect(
			screen.getByText(/Part of the work may be done/),
		).toBeInTheDocument();
	});

	it('WHEN an import was refused as IMPORT_MOSTLY_INVALID THEN the wrong-file hint is shown with the message (JOB-03)', () => {
		const message =
			'57 of the first 100 rows are invalid (line 3: price: Expected a number)';
		renderWithProviders(
			<JobErrorMessage
				job={job({
					type: 'import.csv',
					status: 'DEAD_LETTERED',
					error: jobError('TERMINAL_FAILURE', {
						message,
						reason: 'IMPORT_MOSTLY_INVALID',
					}),
				})}
			/>,
		);

		expect(screen.getByText(IMPORT_MOSTLY_INVALID_HINT)).toBeInTheDocument();
		expect(screen.getByText(message)).toBeInTheDocument();
	});

	it('WHEN a failed job is shown compact, as in a list row THEN its reason, the hint and error.message show, without the meaning', () => {
		const message =
			'57 of the first 100 rows are invalid (line 3: price: Expected a number)';
		renderWithProviders(
			<JobErrorMessage
				variant="compact"
				job={job({
					type: 'import.csv',
					status: 'DEAD_LETTERED',
					error: jobError('TERMINAL_FAILURE', {
						message,
						reason: 'IMPORT_MOSTLY_INVALID',
					}),
				})}
			/>,
		);

		expect(
			screen.getByText(DEAD_LETTER_REASON_LABELS.TERMINAL_FAILURE),
		).toBeInTheDocument();
		expect(screen.getByText(IMPORT_MOSTLY_INVALID_HINT)).toBeInTheDocument();
		expect(screen.getByText(message)).toBeInTheDocument();
		expect(
			screen.queryByText(DEAD_LETTER_REASON_MEANINGS.TERMINAL_FAILURE),
		).not.toBeInTheDocument();
	});

	it('WHEN a failed job with an unknown code is shown compact THEN the reference is shown and the message is never echoed (AD2)', () => {
		const failed = job({
			status: 'DEAD_LETTERED',
			error: { code: 'WORKER_PANIC' as JobErrorCode, message: RAW_MESSAGE },
		});

		renderWithProviders(<JobErrorMessage job={failed} variant="compact" />);

		expect(
			screen.getByText(
				`Something went wrong. Reference: ${failed.correlationId}`,
			),
		).toBeInTheDocument();
		expect(screen.queryByText(RAW_MESSAGE)).not.toBeInTheDocument();
	});

	it('WHEN the error code isn’t one this build knows THEN the reference is shown and the message is never echoed (AD2)', () => {
		const failed = job({
			status: 'DEAD_LETTERED',
			error: {
				code: 'WORKER_PANIC' as JobErrorCode,
				message: RAW_MESSAGE,
			},
		});

		renderWithProviders(<JobErrorMessage job={failed} />);

		expect(
			screen.getByText(
				`Something went wrong. Reference: ${failed.correlationId}`,
			),
		).toBeInTheDocument();
		expect(screen.queryByText(RAW_MESSAGE)).not.toBeInTheDocument();
	});

	it.each([
		['a waiting job', job({ status: 'QUEUED' })],
		['a running job', job({ status: 'RUNNING' })],
		['a finished job', job({ status: 'SUCCEEDED' })],
		[
			'a failed job with no error',
			job({ status: 'DEAD_LETTERED', error: null }),
		],
	])(
		'WHEN %s has no error to explain THEN nothing is rendered',
		(_, subject) => {
			const { container } = renderWithProviders(
				<JobErrorMessage job={subject} />,
			);

			expect(container).toBeEmptyDOMElement();
		},
	);
});

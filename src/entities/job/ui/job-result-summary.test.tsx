import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { fakeUuid, job } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import type { InvalidRowSample } from '../model/job';
import { JobResultSummary } from './job-result-summary';

function factValue(label: string): string | null {
	const term = screen.getByText(label, { selector: 'dt *' });
	return term.closest('div')?.querySelector('dd')?.textContent ?? null;
}

describe('JobResultSummary', () => {
	it.each(['QUEUED', 'RUNNING', 'DEAD_LETTERED', 'CANCELLED'] as const)(
		'WHEN the job is %s THEN there is no result to show',
		(status) => {
			const { container } = renderWithProviders(
				<JobResultSummary job={job({ type: 'import.csv', status })} />,
			);

			expect(container).toBeEmptyDOMElement();
		},
	);

	it('WHEN an import succeeded THEN rows, imported, invalid and at most 10 sample bad rows with line and reason (JOB-02)', () => {
		const invalidSamples: InvalidRowSample[] = Array.from(
			{ length: 12 },
			(_, index) => ({ line: index + 2, reason: `price: bad ${index + 2}` }),
		);
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'import.csv',
					status: 'SUCCEEDED',
					result: { rows: 1200, imported: 1188, invalid: 12, invalidSamples },
				})}
			/>,
		);

		expect(factValue('Rows read')).toBe('1,200');
		expect(factValue('Imported')).toBe('1,188');
		expect(factValue('Invalid rows')).toBe('12');

		const samples = screen.getByRole('table', { name: 'Sample bad rows' });
		const rows = within(samples).getAllByRole('row').slice(1);
		expect(rows).toHaveLength(10);
		expect(within(rows[0]).getByText('2')).toBeInTheDocument();
		expect(within(rows[0]).getByText('price: bad 2')).toBeInTheDocument();
		expect(screen.queryByText('price: bad 12')).not.toBeInTheDocument();
	});

	it('WHEN the facts show as figures THEN each label still names its value, with the samples under them', () => {
		renderWithProviders(
			<JobResultSummary
				factsAs="figures"
				job={job({
					type: 'import.csv',
					status: 'SUCCEEDED',
					result: {
						rows: 1200,
						imported: 1188,
						invalid: 12,
						invalidSamples: [{ line: 2, reason: 'price: bad' }],
					},
				})}
			/>,
		);

		expect(factValue('Rows read')).toBe('1,200');
		expect(factValue('Imported')).toBe('1,188');
		expect(factValue('Invalid rows')).toBe('12');
		expect(
			screen.getByRole('table', { name: 'Sample bad rows' }),
		).toBeInTheDocument();
	});

	it('WHEN the facts show as figures THEN a count of bad rows above zero is red, and a charge reference is code', () => {
		const { unmount } = renderWithProviders(
			<JobResultSummary
				factsAs="figures"
				job={job({
					type: 'import.csv',
					status: 'SUCCEEDED',
					result: { rows: 3, imported: 3, invalid: 0, invalidSamples: [] },
				})}
			/>,
		);
		expect(screen.getByText('0')).not.toHaveClass('text-destructive-text');
		unmount();

		renderWithProviders(
			<JobResultSummary
				factsAs="figures"
				job={job({
					type: 'import.csv',
					status: 'SUCCEEDED',
					result: { rows: 3, imported: 2, invalid: 1, invalidSamples: [] },
				})}
			/>,
		);
		expect(screen.getByText('1')).toHaveClass('text-destructive-text');
	});

	it('WHEN a charge shows as figures THEN its reference is set as code, not as a figure', () => {
		renderWithProviders(
			<JobResultSummary
				factsAs="figures"
				job={job({
					type: 'CHARGE',
					status: 'SUCCEEDED',
					result: { charged: 1500, reference: 'inv_1029' },
				})}
			/>,
		);

		expect(screen.getByText('inv_1029')).toHaveClass('font-mono');
		expect(screen.getByText('1,500 cents')).toHaveClass('font-semibold');
	});

	it('WHEN the samples are collapsed THEN they sit in a closed disclosure titled Sample bad rows, with the hint and the table inside', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({ type: 'import.csv', status: 'SUCCEEDED' })}
				collapseSamples
			/>,
		);

		const disclosure = screen.getByRole('group');
		expect(disclosure.tagName).toBe('DETAILS');
		expect(disclosure).not.toHaveAttribute('open');
		expect(disclosure.querySelector('summary')).toHaveTextContent(
			'Sample bad rows',
		);
		expect(
			within(disclosure).getByText(
				'Line numbers count the header as line 1, as a spreadsheet does.',
			),
		).toBeInTheDocument();
		expect(
			within(disclosure).getByRole('table', { name: 'Sample bad rows' }),
		).toBeInTheDocument();
		expect(factValue('Invalid rows')).toBe('2');
	});

	it('WHEN the facts are hidden THEN only the samples show', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({ type: 'import.csv', status: 'SUCCEEDED' })}
				collapseSamples
				factsAs="none"
			/>,
		);

		expect(screen.queryByRole('term')).not.toBeInTheDocument();
		expect(screen.queryByText('Invalid rows')).not.toBeInTheDocument();
		expect(screen.getByRole('group')).toHaveTextContent('Sample bad rows');
	});

	it('WHEN an import had no bad rows THEN no sample table is shown', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'import.csv',
					status: 'SUCCEEDED',
					result: { rows: 3, imported: 3, invalid: 0, invalidSamples: [] },
				})}
			/>,
		);

		expect(screen.queryByRole('table')).not.toBeInTheDocument();
	});

	it('WHEN an AI batch succeeded THEN superseded and already done are shown, and the skus not found listed (JOB-02)', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'ai.enrich',
					status: 'SUCCEEDED',
					result: {
						requested: 20,
						enriched: 15,
						failed: 1,
						superseded: 2,
						alreadyReady: 1,
						notFound: ['SKU-404', 'SKU-405'],
					},
				})}
			/>,
		);

		expect(factValue('Requested')).toBe('20');
		expect(factValue('Enriched')).toBe('15');
		expect(factValue('Failed')).toBe('1');
		expect(factValue('Superseded')).toBe('2');
		expect(factValue('Already done')).toBe('1');
		const notFound = screen.getByRole('list', { name: 'SKUs not found' });
		expect(within(notFound).getAllByRole('listitem')).toHaveLength(2);
		expect(within(notFound).getByText('SKU-404')).toBeInTheDocument();
	});

	it('WHEN an image batch succeeded THEN every count, superseded and without image included (JOB-02)', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'image.process',
					status: 'SUCCEEDED',
					result: {
						requested: 50,
						processed: 44,
						failed: 2,
						superseded: 1,
						alreadyReady: 0,
						withoutImage: 3,
						notFound: [],
					},
				})}
			/>,
		);

		expect(factValue('Processed')).toBe('44');
		expect(factValue('Superseded')).toBe('1');
		expect(factValue('Already done')).toBe('0');
		expect(factValue('Without image')).toBe('3');
		expect(screen.queryByRole('list')).not.toBeInTheDocument();
	});

	it('WHEN a retried CHARGE found the payment already made THEN deduplicated is shown as the exactly-once proof (JOB-02)', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'CHARGE',
					status: 'SUCCEEDED',
					result: {
						charged: 1999,
						reference: 'order-1001',
						deduplicated: true,
					},
				})}
			/>,
		);

		expect(factValue('Charged')).toBe('1,999 cents');
		expect(factValue('Charge reference')).toBe('order-1001');
		expect(screen.getByText(/charged exactly once/)).toBeInTheDocument();
	});

	it('WHEN a CHARGE ran once THEN no deduplicated note', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'CHARGE',
					status: 'SUCCEEDED',
					result: { charged: 500, reference: 'order-7' },
				})}
			/>,
		);

		expect(factValue('Charged')).toBe('500 cents');
		expect(screen.queryByText(/exactly once/)).not.toBeInTheDocument();
	});

	it('WHEN a MOCK succeeded THEN how long it slept (JOB-02)', () => {
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'MOCK',
					status: 'SUCCEEDED',
					result: { sleptMs: 5000 },
				})}
			/>,
		);

		expect(factValue('Slept')).toBe('5,000 ms');
	});

	it('WHEN the summary step succeeded THEN nothing of its own, only a link to its pipeline (JOB-02)', () => {
		const pipelineId = fakeUuid();
		renderWithProviders(
			<JobResultSummary
				job={job({
					type: 'pipeline.finalize',
					status: 'SUCCEEDED',
					pipelineId,
				})}
			/>,
		);

		expect(screen.queryByRole('term')).not.toBeInTheDocument();
		expect(screen.getByRole('link', { name: 'View pipeline' })).toHaveAttribute(
			'href',
			ROUTING_PATH.PIPELINE_DETAILS(pipelineId),
		);
	});
});

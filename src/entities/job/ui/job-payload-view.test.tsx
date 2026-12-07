import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { fakeUuid, job } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import type { Job } from '../model/job';
import { JobPayloadView } from './job-payload-view';

function factValue(label: string): string | null {
	const term = screen.getByText(label, { selector: 'dt *' });
	return term.closest('div')?.querySelector('dd')?.textContent ?? null;
}

describe('JobPayloadView', () => {
	it('WHEN the job is a MOCK THEN its steps, duration and failure rate (JOB-20)', () => {
		renderWithProviders(
			<JobPayloadView
				job={job({
					type: 'MOCK',
					payload: { steps: 10, durationMs: 20000, failureRate: 0.3 },
				})}
			/>,
		);

		expect(factValue('Steps')).toBe('10');
		expect(factValue('Duration')).toBe('20,000 ms');
		expect(factValue('Failure rate')).toBe('30%');
	});

	it('WHEN the job is a CHARGE THEN its amount in cents, reference and delay (JOB-20)', () => {
		renderWithProviders(
			<JobPayloadView
				job={job({
					type: 'CHARGE',
					payload: { amountCents: 1999, reference: 'order-1001', delayMs: 0 },
				})}
			/>,
		);

		expect(factValue('Amount')).toBe('1,999 cents');
		expect(factValue('Charge reference')).toBe('order-1001');
		expect(factValue('Delay')).toBe('0 ms');
	});

	it('WHEN the job is an import THEN the uploaded file’s key (JOB-20)', () => {
		const key = `uploads/${fakeUuid()}/${fakeUuid()}.csv`;
		renderWithProviders(
			<JobPayloadView job={job({ type: 'import.csv', payload: { key } })} />,
		);

		expect(factValue('File key')).toBe(key);
	});

	it.each(['ai.enrich', 'image.process'] as const)(
		'WHEN the job is an %s batch THEN its skus are listed with their count, repeats included (JOB-20)',
		(type) => {
			const skus = ['SKU-001', 'SKU-002', 'SKU-001'];
			renderWithProviders(
				<JobPayloadView job={job({ type, payload: { skus } })} />,
			);

			expect(screen.getByText('Skus (3)')).toBeInTheDocument();
			const list = screen.getByRole('list', { name: 'Skus' });
			expect(
				within(list)
					.getAllByRole('listitem')
					.map((item) => item.textContent),
			).toEqual(skus);
		},
	);

	it('WHEN the job is the summary step THEN its pipelineId (JOB-20)', () => {
		const pipelineId = fakeUuid();
		renderWithProviders(
			<JobPayloadView
				job={job({
					type: 'pipeline.finalize',
					pipelineId,
					payload: { pipelineId },
				})}
			/>,
		);

		expect(factValue('Pipeline')).toBe(pipelineId);
	});

	it('WHEN the API sends a type this build doesn’t know THEN nothing is rendered', () => {
		const future = { ...job(), type: 'video.encode' } as unknown as Job;

		const { container } = renderWithProviders(<JobPayloadView job={future} />);

		expect(container).toBeEmptyDOMElement();
	});
});

import { act, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Pipeline } from '@/entities/pipeline';

import { job, pipeline } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { RelayTrack } from './relay-track';

const PULSE = 'motion-safe:animate-track-pulse';

const bothRunning = (): Pipeline =>
	pipeline({
		status: 'RUNNING',
		jobs: {
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 2, RUNNING: 1, QUEUED: 3 },
			'image.process': { SUCCEEDED: 1, RUNNING: 2 },
		},
	});

const completedWithErrors = (): Pipeline =>
	pipeline({
		status: 'COMPLETED_WITH_ERRORS',
		jobs: {
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 },
			'image.process': { DEAD_LETTERED: 2 },
			'pipeline.finalize': { SUCCEEDED: 1 },
		},
	});

function preferReducedMotion(): void {
	vi.stubGlobal('matchMedia', (query: string): MediaQueryList => ({
		matches: query === '(prefers-reduced-motion: reduce)',
		media: query,
		onchange: null,
		addListener: () => {},
		removeListener: () => {},
		addEventListener: () => {},
		removeEventListener: () => {},
		dispatchEvent: () => false,
	}));
}

const nodes = (container: HTMLElement) =>
	[...container.querySelectorAll('[data-node]')].map((node) =>
		node.getAttribute('data-node'),
	);

const pulses = (container: HTMLElement) =>
	container.querySelectorAll(`[class*="${PULSE}"]`);

const items = () =>
	within(screen.getByRole('list', { name: 'Pipeline stages' }))
		.getAllByRole('listitem')
		.map((item) => item.textContent);

describe('RelayTrack: full', () => {
	it('WHEN batch stages run while images still hand on AI batches THEN the list names every stage in order with its short status', () => {
		renderWithProviders(<RelayTrack pipeline={bothRunning()} />);

		expect(items()).toStrictEqual([
			'ImportDone',
			'AI enrichment2 batches so far',
			'Images1 of 3 batches',
			'SummaryWaiting',
		]);
	});

	it('WHEN the pipeline finished with errors THEN each node and its label carry the stage’s outcome', () => {
		const { container } = renderWithProviders(
			<RelayTrack pipeline={completedWithErrors()} />,
		);

		expect(nodes(container)).toStrictEqual([
			'done',
			'done-with-errors',
			'failed',
			'done-with-errors',
		]);
		expect(items()).toStrictEqual([
			'ImportDone',
			'AI enrichmentDone with errors',
			'ImagesFailed',
			'SummaryCompleted with errors',
		]);
		expect(screen.getByText('Failed')).toHaveClass('text-destructive-text');
	});

	it('WHEN a stage runs THEN its node is amber and pulses, its status is in amber text, and the lines into it are amber', () => {
		const { container } = renderWithProviders(
			<RelayTrack pipeline={bothRunning()} />,
		);

		expect(pulses(container)).toHaveLength(2);
		expect(
			container.querySelectorAll('[data-node="running"] circle.fill-signal'),
		).toHaveLength(4);
		expect(screen.getByText('1 of 3 batches')).toHaveClass('text-signal-text');
		expect(
			[...container.querySelectorAll('[data-segment="moving"]')].every((line) =>
				line.classList.contains('stroke-signal'),
			),
		).toBe(true);
		expect(
			container.querySelectorAll('[data-segment="pending"][stroke-dasharray]'),
		).not.toHaveLength(0);
	});

	it('WHEN the user prefers reduced motion THEN the running nodes stay amber with no pulse', () => {
		preferReducedMotion();

		const { container } = renderWithProviders(
			<RelayTrack pipeline={bothRunning()} />,
		);

		expect(pulses(container)).toHaveLength(0);
		expect(
			container.querySelectorAll('[data-node="running"] circle.fill-signal'),
		).toHaveLength(2);
	});

	it('WHEN nothing runs THEN nothing pulses and no line is amber', () => {
		const { container } = renderWithProviders(
			<RelayTrack pipeline={completedWithErrors()} />,
		);

		expect(pulses(container)).toHaveLength(0);
		expect(container.querySelector('.stroke-signal')).toBeNull();
		expect(container.querySelector('.fill-signal')).toBeNull();
	});

	it('WHEN the import job is given THEN the import stop follows it, not the pipeline’s counts', () => {
		const subject = pipeline({
			status: 'RUNNING',
			jobs: { 'import.csv': { QUEUED: 1 } },
		});

		renderWithProviders(
			<RelayTrack
				pipeline={subject}
				importJob={job({
					type: 'import.csv',
					id: subject.importJobId,
					pipelineId: subject.id,
					status: 'RUNNING',
				})}
			/>,
		);

		expect(items()[0]).toBe('ImportRunning');
	});

	it('WHEN the pipeline moves on THEN the track redraws from the new counts', () => {
		const subject = bothRunning();
		const { container, rerender } = renderWithProviders(
			<RelayTrack pipeline={subject} />,
		);

		rerender(
			<RelayTrack
				pipeline={{
					...subject,
					jobs: {
						'import.csv': { SUCCEEDED: 1 },
						'ai.enrich': { SUCCEEDED: 6 },
						'image.process': { SUCCEEDED: 3 },
						'pipeline.finalize': { RUNNING: 1 },
					},
				}}
			/>,
		);

		expect(nodes(container)).toStrictEqual(['done', 'done', 'done', 'running']);
		expect(items()[3]).toBe('SummaryRunning');
	});
});

describe('RelayTrack: mini', () => {
	it('WHEN mini THEN it is one image named with every stage’s full status, and shows no text', () => {
		const { container } = renderWithProviders(
			<RelayTrack pipeline={bothRunning()} size="mini" />,
		);

		const track = screen.getByRole('img', {
			name: 'Import: Done. AI enrichment: Running, 2 batches done so far. Images: Running, 1 of 3 batches done. Summary: Waiting.',
		});
		expect(track).toHaveAttribute('tabindex', '0');
		expect(container).toHaveTextContent(/^$/);
		expect(screen.queryByRole('list')).not.toBeInTheDocument();
		expect(nodes(container)).toStrictEqual([
			'done',
			'running',
			'running',
			'waiting',
		]);
		expect(pulses(container)).toHaveLength(2);
	});

	it('WHEN it is focused THEN a tooltip lists every stage with its full status', async () => {
		renderWithProviders(
			<RelayTrack pipeline={completedWithErrors()} size="mini" />,
		);

		act(() => screen.getByRole('img').focus());

		const tooltip = await screen.findByRole('tooltip');
		expect(tooltip).toHaveTextContent(
			'Import DoneAI enrichment Done with errors, 6 of 6 batches done, 1 failedImages Failed, 2 of 2 batches done, 2 failedSummary Completed with errors',
		);
	});

	it('WHEN the user prefers reduced motion THEN the mini track doesn’t pulse either', () => {
		preferReducedMotion();

		const { container } = renderWithProviders(
			<RelayTrack pipeline={bothRunning()} size="mini" />,
		);

		expect(pulses(container)).toHaveLength(0);
		expect(nodes(container)).toContain('running');
	});
});

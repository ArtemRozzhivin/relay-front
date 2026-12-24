import { act, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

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

const cancelledImport = (): Pipeline =>
	pipeline({ status: 'FAILED', jobs: { 'import.csv': { CANCELLED: 1 } } });

const failedImport = (): Pipeline =>
	pipeline({
		status: 'FAILED',
		jobs: {
			'import.csv': { DEAD_LETTERED: 1 },
			'pipeline.finalize': { SUCCEEDED: 1 },
		},
	});

const nodes = (container: HTMLElement) =>
	[...container.querySelectorAll('[data-node]')].map((node) =>
		node.getAttribute('data-node'),
	);

const pulses = (container: HTMLElement) =>
	container.querySelectorAll(`[class*="${PULSE}"]`);

const shapeOf = (container: HTMLElement, state: string): string =>
	[...(container.querySelector(`[data-node="${state}"]`)?.children ?? [])]
		.map((mark) => mark.tagName)
		.join(' ');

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
			'done',
		]);
		expect(items()).toStrictEqual([
			'ImportDone',
			'AI enrichmentDone with errors',
			'ImagesFailed',
			'SummaryDone',
		]);
		expect(screen.getByText('Failed')).toHaveClass('text-destructive-text');
	});

	it('WHEN the pipeline failed THEN the import’s node and label are red, the Summary reads Done in a green node, and no line into it is solid', () => {
		const { container } = renderWithProviders(
			<RelayTrack pipeline={failedImport()} />,
		);

		expect(nodes(container)).toStrictEqual([
			'failed',
			'not-started',
			'not-started',
			'done',
		]);
		expect(items()).toStrictEqual([
			'ImportFailed',
			'AI enrichmentNot started',
			'ImagesNot started',
			'SummaryDone',
		]);
		expect(screen.getByText('Failed')).toHaveClass('text-destructive-text');
		expect(screen.getByText('Done')).not.toHaveClass('text-destructive-text');
		expect(container.querySelector('[data-node="done"] circle')).toHaveClass(
			'fill-success-text',
		);
		expect(
			container.querySelectorAll(
				'[data-segment]:not([data-segment="pending"])',
			),
		).toHaveLength(0);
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

	it('WHEN a stage runs THEN its pulse plays twice and rests', () => {
		const css = readFileSync(
			path.resolve(process.cwd(), 'src/app/styles/globals.css'),
			'utf8',
		);

		expect(css).toMatch(/--animate-track-pulse: track-pulse \S+ \S+ 2;/);
	});

	it('WHEN a running stage’s status changes THEN its pulse starts again, and only its own', () => {
		const subject = bothRunning();
		const { container, rerender } = renderWithProviders(
			<RelayTrack pipeline={subject} />,
		);
		const [enrichBefore, imagesBefore] = pulses(container);

		rerender(
			<RelayTrack
				pipeline={{
					...subject,
					jobs: {
						...subject.jobs,
						'ai.enrich': { SUCCEEDED: 3, RUNNING: 1, QUEUED: 2 },
					},
				}}
			/>,
		);

		const [enrichAfter, imagesAfter] = pulses(container);
		expect(items()[1]).toBe('AI enrichment3 batches so far');
		expect(enrichAfter).not.toBe(enrichBefore);
		expect(imagesAfter).toBe(imagesBefore);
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
			'Import DoneAI enrichment Done with errors, 6 of 6 batches done, 1 failedImages Failed, 2 of 2 batches done, 2 failedSummary Done, recorded the pipeline as completed with errors',
		);
	});

	it('WHEN the pipeline failed THEN its name says the summary is done and what it recorded, and the import failed', () => {
		const { container } = renderWithProviders(
			<RelayTrack pipeline={failedImport()} size="mini" />,
		);

		expect(
			screen.getByRole('img', {
				name: 'Import: Failed. AI enrichment: Not started. Images: Not started. Summary: Done, recorded the pipeline as failed.',
			}),
		).toBeInTheDocument();
		expect(nodes(container)).toStrictEqual([
			'failed',
			'not-started',
			'not-started',
			'done',
		]);
	});

	it('WHEN it is focused THEN screen readers get the stages once, from its name, and no image inside it', async () => {
		renderWithProviders(
			<RelayTrack pipeline={completedWithErrors()} size="mini" />,
		);
		const track = screen.getByRole('img');

		act(() => track.focus());
		await screen.findByRole('tooltip');

		expect(track).not.toHaveAttribute('aria-describedby');
		expect(track.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
	});

	it('WHEN mini THEN done, done with errors, failed and cancelled each have a shape of their own, not only a colour', () => {
		const { container } = renderWithProviders(
			<>
				<RelayTrack pipeline={completedWithErrors()} size="mini" />
				<RelayTrack pipeline={cancelledImport()} size="mini" />
			</>,
		);

		const shapes = ['done', 'done-with-errors', 'failed', 'cancelled'].map(
			(state) => shapeOf(container, state),
		);

		expect(shapes.every((shape) => shape !== '')).toBe(true);
		expect(new Set(shapes).size).toBe(shapes.length);
	});
});

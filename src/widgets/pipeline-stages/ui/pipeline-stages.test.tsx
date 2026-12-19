import { act, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Job } from '@/entities/job';
import type { Pipeline, PipelineJobCounts } from '@/entities/pipeline';

import { IMPORT_QUIET_MS } from '@/shared/config';
import { Button } from '@/shared/ui';

import {
	job,
	jobError,
	type JobFixture,
	pipeline,
	pipelineSummary,
} from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { PipelineStages } from './pipeline-stages';

function importOf(subject: Pipeline, overrides: JobFixture<'import.csv'>): Job {
	return job({
		type: 'import.csv',
		pipelineId: subject.id,
		...overrides,
		id: subject.importJobId,
	});
}

function running(jobs: PipelineJobCounts = { 'import.csv': { RUNNING: 1 } }) {
	return pipeline({ status: 'RUNNING', jobs });
}

function stageItem(title: string): HTMLElement {
	const item = screen.getByRole('heading', { name: title }).closest('li');
	if (item === null) throw new Error(`No stage named ${title}`);
	return item;
}

afterEach(() => {
	vi.useRealTimers();
});

describe('PipelineStages: the import stage — PIPE-03, U13, PIPE-13', () => {
	it('WHEN a RUNNING import stage renders THEN it shows rows read and no Cancel button', () => {
		const subject = running();
		renderWithProviders(
			<PipelineStages
				pipeline={subject}
				importJob={importOf(subject, {
					status: 'RUNNING',
					progress: { processed: 1500 },
				})}
			/>,
		);

		const stage = stageItem('Import');
		expect(within(stage).getByText('1,500 rows read')).toBeInTheDocument();
		expect(
			within(stage).getByRole('progressbar', { name: 'Progress' }),
		).not.toHaveAttribute('aria-valuenow');
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(screen.queryByText(/cancel|stop/i)).not.toBeInTheDocument();
	});

	it('WHEN a running import reports nothing for IMPORT_QUIET_MS THEN it reads "Finishing import…" in a status region that was there before it (R14)', () => {
		vi.useFakeTimers();
		const subject = running();
		renderWithProviders(
			<PipelineStages
				pipeline={subject}
				importJob={importOf(subject, {
					status: 'RUNNING',
					progress: { processed: 120 },
				})}
			/>,
		);
		expect(screen.queryByText('Finishing import…')).not.toBeInTheDocument();
		const status = within(stageItem('Import')).getByRole('status');
		expect(status).toBeEmptyDOMElement();

		act(() => {
			vi.advanceTimersByTime(IMPORT_QUIET_MS);
		});

		expect(status).toHaveTextContent('Finishing import…');
		expect(screen.getByText('120 rows read')).toBeInTheDocument();
	});

	it('WHEN the import succeeded with bad rows THEN it shows the counts, the samples and the download only', () => {
		const subject = running({
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { QUEUED: 6 },
		});
		renderWithProviders(
			<PipelineStages
				pipeline={subject}
				importJob={importOf(subject, { status: 'SUCCEEDED' })}
			/>,
		);

		const stage = stageItem('Import');
		expect(within(stage).getByText('Imported')).toBeInTheDocument();
		expect(within(stage).getByText('118')).toBeInTheDocument();
		const samples = within(stage).getByRole('group');
		expect(samples).not.toHaveAttribute('open');
		expect(
			within(samples).getByRole('table', { name: 'Sample bad rows' }),
		).toBeInTheDocument();
		expect(
			within(stage)
				.getAllByRole('button')
				.map((button) => button.textContent),
		).toStrictEqual(['Download error report']);
	});

	it('WHEN the import failed THEN it explains why, with no retry or cancel', () => {
		const subject = pipeline({
			status: 'FAILED',
			jobs: {
				'import.csv': { DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		});
		renderWithProviders(
			<PipelineStages
				pipeline={subject}
				importJob={importOf(subject, {
					status: 'DEAD_LETTERED',
					error: jobError('TERMINAL_FAILURE', {
						message: 'The file has no sku, price column',
					}),
				})}
			/>,
		);

		const stage = stageItem('Import');
		expect(
			within(stage).getByText("Can't be fixed by retrying"),
		).toBeInTheDocument();
		expect(
			within(stage).getByText('The file has no sku, price column'),
		).toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(
			within(stageItem('Images')).getByText(
				'The import didn’t finish, so no batches were handed out.',
			),
		).toBeInTheDocument();
	});
});

describe('PipelineStages: the import stage while its job loads', () => {
	const placeholders = (stage: HTMLElement) =>
		stage.querySelectorAll('[aria-hidden="true"] [data-slot="skeleton"]');

	it('WHEN the import succeeded and its job is loading THEN placeholders stand in for the facts, the samples and the download, and nothing else shows', () => {
		const subject = running({
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { QUEUED: 6 },
		});
		renderWithProviders(<PipelineStages pipeline={subject} importJobLoading />);

		const stage = stageItem('Import');
		expect(stage).toHaveTextContent(/^Import$/);
		expect(placeholders(stage)).toHaveLength(5);
		expect(within(stage).queryByRole('term')).not.toBeInTheDocument();
		expect(within(stage).queryByRole('button')).not.toBeInTheDocument();
	});

	it('WHEN the finished pipeline’s summary counts no invalid rows THEN the placeholders stand in for the facts only', () => {
		const subject = pipeline({
			status: 'COMPLETED',
			summary: {
				...pipelineSummary('COMPLETED'),
				import: { rows: 3, imported: 3, invalid: 0 },
			},
		});
		renderWithProviders(<PipelineStages pipeline={subject} importJobLoading />);

		expect(placeholders(stageItem('Import'))).toHaveLength(3);
	});

	it('WHEN the import runs and its job is loading THEN a placeholder stands in for the bar and rows read', () => {
		renderWithProviders(
			<PipelineStages pipeline={running()} importJobLoading />,
		);

		const stage = stageItem('Import');
		expect(placeholders(stage)).toHaveLength(2);
		expect(within(stage).queryByRole('progressbar')).not.toBeInTheDocument();
	});

	it('WHEN the import waits and its job is loading THEN no placeholder shows, as the loaded stage holds nothing either', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={running({ 'import.csv': { QUEUED: 1 } })}
				importJobLoading
			/>,
		);

		expect(placeholders(stageItem('Import'))).toHaveLength(0);
	});

	it('WHEN the import job isn’t loading and isn’t there (it failed to load) THEN the section shows the stage’s state only', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': { QUEUED: 6 },
				})}
				importJob={null}
			/>,
		);

		const stage = stageItem('Import');
		expect(stage).toHaveTextContent(/^ImportDone$/);
		expect(placeholders(stage)).toHaveLength(0);
	});
});

describe('PipelineStages: batch stages and the summary — PIPE-02, PIPE-04, PIPE-05', () => {
	it('WHEN batches are going THEN each stage shows its per-batch progress', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': {
						SUCCEEDED: 11,
						DEAD_LETTERED: 1,
						RUNNING: 2,
						QUEUED: 36,
					},
				})}
			/>,
		);

		const enrich = stageItem('AI enrichment');
		expect(
			within(enrich).getByRole('progressbar', {
				name: 'AI enrichment progress',
			}),
		).toHaveAttribute('aria-valuetext', '12 of 50 batches done, 1 failed');
		expect(
			within(enrich).getByText('12 of 50 batches done, 1 failed'),
		).toBeInTheDocument();
		expect(
			within(stageItem('Images')).getByText('No products needed images'),
		).toBeInTheDocument();
		expect(
			within(screen.getByRole('list', { name: 'Stage details' }))
				.getAllByRole('listitem')
				.map((item) => within(item).getByRole('heading').textContent),
		).toStrictEqual(['Import', 'AI enrichment', 'Images']);
	});

	it('WHEN image batches are still going and hand on AI batches THEN AI enrichment shows the running count with no bar', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': { SUCCEEDED: 4 },
					'image.process': { SUCCEEDED: 1, RUNNING: 1 },
				})}
			/>,
		);

		const enrich = stageItem('AI enrichment');
		expect(within(enrich).queryByRole('progressbar')).not.toBeInTheDocument();
		expect(enrich).toHaveTextContent(/^AI enrichment4 batches done so far$/);
		expect(
			within(stageItem('Images')).getByRole('progressbar', {
				name: 'Images progress',
			}),
		).toHaveAttribute('aria-valuenow', '50');
	});

	it('WHEN every product has an image and no AI batch exists yet THEN AI enrichment waits for the images, with no bar', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'image.process': { RUNNING: 2 },
				})}
			/>,
		);

		const enrich = stageItem('AI enrichment');
		expect(
			within(enrich).getByText(
				'Waiting for images. A product with a photo is enriched once its image is tried.',
			),
		).toBeInTheDocument();
		expect(within(enrich).queryByRole('progressbar')).not.toBeInTheDocument();
		expect(within(enrich).queryByText('Nothing to do')).not.toBeInTheDocument();
	});

	it('WHEN an image batch failed THEN AI enrichment notes that its products weren’t enriched, outside the bar’s text', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={pipeline({
					status: 'COMPLETED_WITH_ERRORS',
					jobs: {
						'import.csv': { SUCCEEDED: 1 },
						'ai.enrich': { SUCCEEDED: 3 },
						'image.process': { SUCCEEDED: 1, DEAD_LETTERED: 1 },
						'pipeline.finalize': { SUCCEEDED: 1 },
					},
				})}
			/>,
		);

		const enrich = stageItem('AI enrichment');
		expect(
			within(enrich).getByText(
				'Products from a failed image batch weren’t enriched.',
			),
		).toBeInTheDocument();
		expect(
			within(enrich).getByRole('progressbar', {
				name: 'AI enrichment progress',
			}),
		).toHaveAttribute('aria-valuetext', '3 of 3 batches done');
	});

	it('WHEN a batch is retried after the pipeline finished THEN its stage says the status and summary stay (PIPE-14)', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={pipeline({
					status: 'COMPLETED_WITH_ERRORS',
					jobs: {
						'import.csv': { SUCCEEDED: 1 },
						'ai.enrich': { SUCCEEDED: 5, RUNNING: 1 },
						'pipeline.finalize': { SUCCEEDED: 1 },
					},
				})}
			/>,
		);

		expect(
			within(stageItem('AI enrichment')).getByText(
				'A batch retried after the pipeline finished is still going. The pipeline’s status and summary won’t change.',
			),
		).toBeInTheDocument();
	});

	it('WHEN the summary step failed and the page passes an action THEN the summary stage holds it', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'pipeline.finalize': { DEAD_LETTERED: 1 },
				})}
				summaryAction={<Button type="button">Retry</Button>}
			/>,
		);

		const summary = stageItem('Summary');
		expect(
			within(summary).getByText(
				'The summary step failed. Until it is retried, the pipeline stays running and no new import can start.',
			),
		).toBeInTheDocument();
		expect(
			within(summary).getByRole('button', { name: 'Retry' }),
		).toBeInTheDocument();
	});
});

describe('PipelineStages: the details beside the track', () => {
	it('WHEN a finished pipeline renders THEN its sections carry no status badge and no Summary section stands empty', () => {
		const subject = pipeline({ status: 'COMPLETED' });
		renderWithProviders(
			<PipelineStages
				pipeline={subject}
				importJob={importOf(subject, { status: 'SUCCEEDED' })}
			/>,
		);

		const details = screen.getByRole('list', { name: 'Stage details' });
		expect(
			within(details)
				.getAllByRole('heading')
				.map((heading) => heading.textContent),
		).toStrictEqual(['Import', 'AI enrichment', 'Images']);
		expect(within(details).queryByText('Done')).not.toBeInTheDocument();
		expect(within(details).queryByText('Completed')).not.toBeInTheDocument();
		expect(
			screen.queryByRole('list', { name: 'Pipeline stages' }),
		).not.toBeInTheDocument();
	});

	it('WHEN the summary is being written THEN its section says so', () => {
		renderWithProviders(
			<PipelineStages
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': { SUCCEEDED: 6 },
					'pipeline.finalize': { RUNNING: 1 },
				})}
			/>,
		);

		expect(stageItem('Summary')).toHaveTextContent(
			/^SummaryWriting the summary$/,
		);
	});
});

describe('PipelineStages: compact — OVER-01', () => {
	it('WHEN compact THEN the four stages show as rows with their status and progress, without actions or samples', () => {
		const subject = running({
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 3, RUNNING: 1, QUEUED: 2 },
			'image.process': { SUCCEEDED: 2 },
		});
		renderWithProviders(
			<PipelineStages
				variant="compact"
				pipeline={subject}
				importJob={importOf(subject, { status: 'SUCCEEDED' })}
			/>,
		);

		const rows = within(
			screen.getByRole('list', { name: 'Pipeline stages' }),
		).getAllByRole('listitem');
		expect(rows.map((row) => row.textContent)).toStrictEqual([
			'ImportDone118 imported, 2 invalid',
			'AI enrichmentRunning3 of 6 batches done',
			'ImagesDone2 of 2 batches done',
			'SummaryWaiting',
		]);
		expect(
			screen.getByRole('progressbar', { name: 'AI enrichment progress' }),
		).toHaveAttribute('aria-valuenow', '50');
		expect(screen.queryByRole('heading')).not.toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
		expect(screen.queryByRole('table')).not.toBeInTheDocument();
	});

	it('WHEN compact and image batches are still going THEN the AI enrichment row has the running count and no bar', () => {
		renderWithProviders(
			<PipelineStages
				variant="compact"
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': { SUCCEEDED: 2, RUNNING: 1 },
					'image.process': { QUEUED: 1 },
				})}
			/>,
		);

		const rows = within(
			screen.getByRole('list', { name: 'Pipeline stages' }),
		).getAllByRole('listitem');
		expect(rows[1]).toHaveTextContent(
			/^AI enrichmentRunning2 batches done so far$/,
		);
		expect(
			screen.queryByRole('progressbar', { name: 'AI enrichment progress' }),
		).not.toBeInTheDocument();
	});

	it('WHEN compact, every image batch failed and none handed on an AI batch THEN the AI enrichment row reads Not started with why', () => {
		renderWithProviders(
			<PipelineStages
				variant="compact"
				pipeline={pipeline({
					status: 'COMPLETED_WITH_ERRORS',
					jobs: {
						'import.csv': { SUCCEEDED: 1 },
						'image.process': { DEAD_LETTERED: 1 },
						'pipeline.finalize': { SUCCEEDED: 1 },
					},
				})}
			/>,
		);

		const rows = within(
			screen.getByRole('list', { name: 'Pipeline stages' }),
		).getAllByRole('listitem');
		expect(rows[1]).toHaveTextContent(
			/^AI enrichmentNot startedProducts from a failed image batch weren’t enriched\.$/,
		);
	});

	it('WHEN compact and the import goes quiet THEN the row reads "Finishing import…", with no Cancel', () => {
		vi.useFakeTimers();
		const subject = running();
		renderWithProviders(
			<PipelineStages
				variant="compact"
				pipeline={subject}
				importJob={importOf(subject, {
					status: 'RUNNING',
					progress: { processed: 500 },
				})}
			/>,
		);

		act(() => {
			vi.advanceTimersByTime(IMPORT_QUIET_MS);
		});

		expect(screen.getByRole('status')).toHaveTextContent('Finishing import…');
		expect(screen.getByText('500 rows read')).toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});
});

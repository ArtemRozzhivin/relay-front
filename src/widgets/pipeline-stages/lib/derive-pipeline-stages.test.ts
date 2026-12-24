import { describe, expect, it } from 'vitest';

import type { Job } from '@/entities/job';
import type {
	Pipeline,
	PipelineJobCounts,
	PipelineStatus,
} from '@/entities/pipeline';

import {
	job,
	jobError,
	type JobFixture,
	pipeline,
	pipelineSummary,
} from '@/__tests__/fixtures';

import { derivePipelineStages } from './derive-pipeline-stages';

function importOf(subject: Pipeline, overrides: JobFixture<'import.csv'>): Job {
	return job({
		type: 'import.csv',
		pipelineId: subject.id,
		...overrides,
		id: subject.importJobId,
	});
}

function pipelineWith(
	status: PipelineStatus,
	jobs: PipelineJobCounts,
	rest: Partial<Pipeline> = {},
): Pipeline {
	return pipeline({ status, jobs, ...rest });
}

describe('derivePipelineStages: batch stages — PIPE-04, PIPE-05, docs/relay/domain.md § Its stages', () => {
	it.each<{
		name: string;
		status: PipelineStatus;
		jobs: PipelineJobCounts;
		enrich: [state: string, label: string, detail: string];
		images: [state: string, label: string, detail: string];
	}>([
		{
			name: 'the import is queued, nothing fanned out',
			status: 'RUNNING',
			jobs: { 'import.csv': { QUEUED: 1 } },
			enrich: ['waiting', 'Waiting', 'Waiting for the import'],
			images: ['waiting', 'Waiting', 'Waiting for the import'],
		},
		{
			name: 'the import is reading rows',
			status: 'RUNNING',
			jobs: { 'import.csv': { RUNNING: 1 } },
			enrich: ['waiting', 'Waiting', 'Waiting for the import'],
			images: ['waiting', 'Waiting', 'Waiting for the import'],
		},
		{
			name: 'the import fanned out but is still running',
			status: 'RUNNING',
			jobs: {
				'import.csv': { RUNNING: 1 },
				'ai.enrich': { QUEUED: 50 },
			},
			enrich: ['running', 'Running', '0 of 50 batches done'],
			images: ['nothing-to-do', 'Nothing to do', 'No products needed images'],
		},
		{
			name: 'batches are going, one failed',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': {
					SUCCEEDED: 11,
					DEAD_LETTERED: 1,
					RUNNING: 2,
					QUEUED: 36,
				},
				'image.process': { SUCCEEDED: 17, CANCELLED: 1, RUNNING: 2 },
			},
			enrich: ['running', 'Running', '12 batches done so far, 1 failed'],
			images: ['running', 'Running', '18 of 20 batches done, 1 failed'],
		},
		{
			name: 'the import succeeded and wrote no AI batch',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { SUCCEEDED: 1 },
			},
			enrich: [
				'nothing-to-do',
				'Nothing to do',
				'No products needed enriching',
			],
			images: ['done', 'Done', '1 of 1 batch done'],
		},
		{
			name: 'the import succeeded and wrote no batch at all',
			status: 'RUNNING',
			jobs: { 'import.csv': { SUCCEEDED: 1 } },
			enrich: [
				'nothing-to-do',
				'Nothing to do',
				'No products needed enriching',
			],
			images: ['nothing-to-do', 'Nothing to do', 'No products needed images'],
		},
		{
			name: 'the import dead-lettered before it fanned out (summary pending)',
			status: 'RUNNING',
			jobs: { 'import.csv': { DEAD_LETTERED: 1 } },
			enrich: [
				'not-started',
				'Not started',
				'The import didn’t finish, so no batches were handed out.',
			],
			images: [
				'not-started',
				'Not started',
				'The import didn’t finish, so no batches were handed out.',
			],
		},
		{
			name: 'FAILED: the import failed before fan-out',
			status: 'FAILED',
			jobs: {
				'import.csv': { DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			enrich: [
				'not-started',
				'Not started',
				'The import didn’t finish, so no batches were handed out.',
			],
			images: [
				'not-started',
				'Not started',
				'The import didn’t finish, so no batches were handed out.',
			],
		},
		{
			name: 'FAILED, its import retried to success afterwards (no batches start)',
			status: 'FAILED',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			enrich: [
				'not-started',
				'Not started',
				'The import didn’t finish, so no batches were handed out.',
			],
			images: [
				'not-started',
				'Not started',
				'The import didn’t finish, so no batches were handed out.',
			],
		},
		{
			name: 'COMPLETED',
			status: 'COMPLETED',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			enrich: ['done', 'Done', '6 of 6 batches done'],
			images: ['nothing-to-do', 'Nothing to do', 'No products needed images'],
		},
		{
			name: 'COMPLETED_WITH_ERRORS, some batches failed',
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 },
				'image.process': { DEAD_LETTERED: 2, CANCELLED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			enrich: [
				'done-with-errors',
				'Done with errors',
				'6 of 6 batches done, 1 failed',
			],
			images: ['failed', 'Failed', '3 of 3 batches done, 3 failed'],
		},
	])(
		'WHEN $name THEN the batch stages follow the counts',
		({ status, jobs, enrich, images }) => {
			const stages = derivePipelineStages(pipelineWith(status, jobs));

			expect([
				stages.enrich.state,
				stages.enrich.label,
				stages.enrich.detail,
			]).toStrictEqual(enrich);
			expect([
				stages.images.state,
				stages.images.label,
				stages.images.detail,
			]).toStrictEqual(images);
		},
	);

	it('WHEN a stage has batches THEN its progress is per batch, from done over total', () => {
		const stages = derivePipelineStages(
			pipelineWith('RUNNING', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': {
					SUCCEEDED: 11,
					DEAD_LETTERED: 1,
					RUNNING: 2,
					QUEUED: 36,
				},
			}),
		);

		expect(stages.enrich.percent).toBe(24);
		expect(stages.enrich.counts).toMatchObject({
			total: 50,
			done: 12,
			failed: 1,
		});
		expect(stages.images.percent).toBeNull();
	});

	it('WHEN AI batches flap between RUNNING and QUEUED (R15) THEN the stage stays Running', () => {
		const busy = derivePipelineStages(
			pipelineWith('RUNNING', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 2, RUNNING: 1, QUEUED: 3 },
			}),
		);
		const handedBack = derivePipelineStages(
			pipelineWith('RUNNING', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 2, QUEUED: 4 },
			}),
		);

		expect([
			busy.enrich.state,
			busy.enrich.label,
			busy.enrich.tone,
		]).toStrictEqual(['running', 'Running', 'running']);
		expect([
			handedBack.enrich.state,
			handedBack.enrich.label,
			handedBack.enrich.tone,
		]).toStrictEqual(['running', 'Running', 'running']);
	});

	it('WHEN the import job already says SUCCEEDED but the pipeline snapshot predates the fan-out THEN the stages keep waiting', () => {
		const subject = pipelineWith('RUNNING', { 'import.csv': { RUNNING: 1 } });

		const stages = derivePipelineStages(
			subject,
			importOf(subject, { status: 'SUCCEEDED' }),
		);

		expect(stages.import.state).toBe('done');
		expect(stages.enrich.state).toBe('waiting');
		expect(stages.images.state).toBe('waiting');
	});
});

describe('derivePipelineStages: photos first, AI batches handed on by image batches', () => {
	const WAITING_FOR_IMAGES =
		'Waiting for images. A product with a photo is enriched once its image is tried.';
	const FAILED_IMAGES_NOTE =
		'Products from a failed image batch weren’t enriched.';

	it.each<[string, PipelineJobCounts]>([
		[
			'the import is done',
			{
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { SUCCEEDED: 1, RUNNING: 2, QUEUED: 3 },
			},
		],
		[
			'the import fanned out but is still running',
			{
				'import.csv': { RUNNING: 1 },
				'image.process': { QUEUED: 6 },
			},
		],
	])(
		'WHEN every product has an image, image batches are going and %s, with no AI batch yet THEN AI enrichment waits for the images, never "Nothing to do"',
		(_name, jobs) => {
			const { enrich } = derivePipelineStages(pipelineWith('RUNNING', jobs));

			expect(enrich).toMatchObject({
				state: 'waiting',
				label: 'Waiting',
				tone: 'waiting',
				detail: WAITING_FOR_IMAGES,
				counts: null,
				percent: null,
				notes: [],
			});
		},
	);

	it('WHEN every AI batch so far succeeded but an image batch is still going THEN AI enrichment is running, with a running count and no percent', () => {
		const { enrich } = derivePipelineStages(
			pipelineWith('RUNNING', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 4 },
				'image.process': { SUCCEEDED: 1, RUNNING: 1 },
			}),
		);

		expect(enrich).toMatchObject({
			state: 'running',
			label: 'Running',
			tone: 'running',
			detail: '4 batches done so far',
			percent: null,
			notes: [],
		});
		expect(enrich.counts).toMatchObject({ total: 4, done: 4 });
	});

	it.each<[string, PipelineJobCounts['ai.enrich'], string]>([
		['none is done', { QUEUED: 2 }, '0 batches done so far'],
		['one is done', { SUCCEEDED: 1, RUNNING: 1 }, '1 batch done so far'],
		[
			'four are done, one of them failed',
			{ SUCCEEDED: 3, DEAD_LETTERED: 1, RUNNING: 1, QUEUED: 1 },
			'4 batches done so far, 1 failed',
		],
	])(
		'WHEN an image batch is queued and %s of the AI batches so far THEN the running count reads "%s"',
		(_name, aiBatches, detail) => {
			const { enrich } = derivePipelineStages(
				pipelineWith('RUNNING', {
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': aiBatches,
					'image.process': { QUEUED: 1 },
				}),
			);

			expect(enrich).toMatchObject({ state: 'running', detail, percent: null });
		},
	);

	it.each<{
		name: string;
		status: PipelineStatus;
		jobs: PipelineJobCounts;
		enrich: [state: string, detail: string, percent: number | null];
	}>([
		{
			name: 'the pipeline has no image batch',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 3, RUNNING: 1 },
			},
			enrich: ['running', '3 of 4 batches done', 75],
		},
		{
			name: 'every image batch has finished',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 7 },
				'image.process': { SUCCEEDED: 2 },
			},
			enrich: ['done', '7 of 7 batches done', 100],
		},
		{
			name: 'every image batch has finished and handed on nothing',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { SUCCEEDED: 2 },
			},
			enrich: ['nothing-to-do', 'No products needed enriching', null],
		},
		{
			name: 'the pipeline is final and an image batch retried after it is going',
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 2, RUNNING: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			enrich: ['done', '6 of 6 batches done', 100],
		},
		{
			name: 'the summary step dead-lettered and a failed image batch’s retry is going',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 3 },
				'image.process': { SUCCEEDED: 1, RUNNING: 1 },
				'pipeline.finalize': { DEAD_LETTERED: 1 },
			},
			enrich: ['done', '3 of 3 batches done', 100],
		},
		{
			name: 'the summary job is queued before the status is written, with an image batch going',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 2, DEAD_LETTERED: 1 },
				'image.process': { SUCCEEDED: 1, QUEUED: 1 },
				'pipeline.finalize': { QUEUED: 1 },
			},
			enrich: ['done-with-errors', '3 of 3 batches done, 1 failed', 100],
		},
	])(
		'WHEN $name THEN AI enrichment follows its own counts, with their total',
		({ status, jobs, enrich }) => {
			const stage = derivePipelineStages(pipelineWith(status, jobs)).enrich;

			expect([stage.state, stage.detail, stage.percent]).toStrictEqual(enrich);
			expect(stage.notes).toStrictEqual([]);
		},
	);

	it.each<{
		name: string;
		status: PipelineStatus;
		jobs: PipelineJobCounts;
		enrich: [state: string, detail: string];
	}>([
		{
			name: 'one dead-lettered and the pipeline finished',
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 3 },
				'image.process': { SUCCEEDED: 1, DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			enrich: ['done', '3 of 3 batches done'],
		},
		{
			name: 'one was cancelled and another is going',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 2 },
				'image.process': { CANCELLED: 1, RUNNING: 1 },
			},
			enrich: ['running', '2 batches done so far'],
		},
		{
			name: 'one dead-lettered and another is going, with no AI batch yet',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { DEAD_LETTERED: 1, RUNNING: 1 },
			},
			enrich: ['waiting', WAITING_FOR_IMAGES],
		},
	])(
		'WHEN an image batch failed: $name THEN AI enrichment adds that its products weren’t enriched',
		({ status, jobs, enrich }) => {
			const stages = derivePipelineStages(pipelineWith(status, jobs));

			expect([stages.enrich.state, stages.enrich.detail]).toStrictEqual(enrich);
			expect(stages.enrich.notes).toStrictEqual([FAILED_IMAGES_NOTE]);
			expect(stages.images.notes).toStrictEqual([]);
		},
	);

	it.each<[string, PipelineStatus, PipelineJobCounts]>([
		[
			'the pipeline finished',
			'COMPLETED_WITH_ERRORS',
			{
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { DEAD_LETTERED: 2, CANCELLED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
		],
		[
			'the summary is still to come',
			'RUNNING',
			{
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { DEAD_LETTERED: 1 },
			},
		],
		[
			'the import is still running',
			'RUNNING',
			{
				'import.csv': { RUNNING: 1 },
				'image.process': { CANCELLED: 1 },
			},
		],
	])(
		'WHEN every image batch failed, none handed on an AI batch and %s THEN AI enrichment reads Not started, with their products not enriched, never "Nothing to do"',
		(_name, status, jobs) => {
			const { enrich } = derivePipelineStages(pipelineWith(status, jobs));

			expect(enrich).toMatchObject({
				state: 'not-started',
				label: 'Not started',
				tone: 'neutral',
				detail: FAILED_IMAGES_NOTE,
				counts: null,
				percent: null,
				notes: [],
			});
		},
	);

	it('WHEN an image batch failed and an AI batch is retried after the pipeline finished THEN AI enrichment carries both notes', () => {
		const { enrich } = derivePipelineStages(
			pipelineWith('COMPLETED_WITH_ERRORS', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 2, RUNNING: 1 },
				'image.process': { SUCCEEDED: 1, DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			}),
		);

		expect(enrich.notes).toStrictEqual([
			FAILED_IMAGES_NOTE,
			'A batch retried after the pipeline finished is still going. The pipeline’s status and summary won’t change.',
		]);
	});
});

describe('derivePipelineStages: final statuses and the summary — PIPE-02, PIPE-14', () => {
	it('WHEN a batch failed, then a retry succeeded before the summary (COMPLETED_WITH_ERRORS, failedBatches: 0) THEN the stages are Done and the summary still recorded Completed with errors', () => {
		const subject = pipelineWith(
			'COMPLETED_WITH_ERRORS',
			{
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			{
				summary: {
					import: { rows: 120, imported: 118, invalid: 2 },
					enrich: { batches: 6, failedBatches: 0, enriched: 118, failed: 0 },
					images: { batches: 3, failedBatches: 0, processed: 118, failed: 0 },
				},
			},
		);

		const stages = derivePipelineStages(subject);

		expect(stages.enrich.state).toBe('done');
		expect(stages.images.state).toBe('done');
		expect(stages.summary).toMatchObject({
			state: 'done',
			label: 'Done',
			recorded: 'recorded the pipeline as completed with errors',
		});
	});

	it('WHEN the summary says a batch failed but its retry has since succeeded THEN the stage follows the counts, not the summary', () => {
		const subject = pipelineWith(
			'COMPLETED_WITH_ERRORS',
			{
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			{ summary: pipelineSummary('COMPLETED_WITH_ERRORS') },
		);

		const stages = derivePipelineStages(subject);

		expect(stages.enrich).toMatchObject({
			state: 'done',
			detail: '6 of 6 batches done',
		});
		expect(stages.summary.recorded).toBe(
			'recorded the pipeline as completed with errors',
		);
	});

	it('WHEN a batch is retried after the pipeline finished THEN its stage runs again and the status stays (PIPE-14)', () => {
		const stages = derivePipelineStages(
			pipelineWith('COMPLETED_WITH_ERRORS', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 5, QUEUED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			}),
		);

		expect(stages.enrich).toMatchObject({
			state: 'running',
			detail: '5 of 6 batches done',
			notes: [
				'A batch retried after the pipeline finished is still going. The pipeline’s status and summary won’t change.',
			],
		});
		expect(stages.summary).toMatchObject({
			state: 'done',
			recorded: 'recorded the pipeline as completed with errors',
		});
	});

	it('WHEN batches are still going in a RUNNING pipeline THEN no retried-after-finish note', () => {
		const stages = derivePipelineStages(
			pipelineWith('RUNNING', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 5, QUEUED: 1 },
			}),
		);

		expect(stages.enrich.notes).toStrictEqual([]);
	});

	const RECORDED = {
		COMPLETED: 'recorded the pipeline as completed',
		COMPLETED_WITH_ERRORS: 'recorded the pipeline as completed with errors',
		FAILED: 'recorded the pipeline as failed',
	} as const;

	it.each<
		[keyof typeof RECORDED, string, PipelineJobCounts['pipeline.finalize']]
	>(
		(['COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED'] as const).flatMap(
			(status) => [
				[status, 'succeeded', { SUCCEEDED: 1 }],
				[status, 'still reads RUNNING after writing it', { RUNNING: 1 }],
				[status, 'was re-driven after writing it', { QUEUED: 1 }],
				[
					status,
					'dead-lettered on a run after writing it',
					{ DEAD_LETTERED: 1 },
				],
			],
		),
	)(
		'WHEN the pipeline is %s and its summary job %s THEN the summary stage is Done and says what it recorded, never the pipeline’s status as its own',
		(status, _job, finalize) => {
			const { summary } = derivePipelineStages(
				pipelineWith(status, {
					'import.csv': { SUCCEEDED: 1 },
					'pipeline.finalize': finalize,
				}),
			);

			expect(summary).toStrictEqual({
				key: 'summary',
				title: 'Summary',
				state: 'done',
				label: 'Done',
				tone: 'done',
				detail: null,
				recorded: RECORDED[status],
			});
		},
	);

	it('WHEN the import was cancelled and the pipeline FAILED THEN the import keeps the failure and the summary stage is Done, having recorded it', () => {
		const stages = derivePipelineStages(
			pipelineWith('FAILED', {
				'import.csv': { CANCELLED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			}),
		);

		expect(stages.import).toMatchObject({
			state: 'cancelled',
			label: 'Cancelled',
		});
		expect(stages.summary).toMatchObject({
			state: 'done',
			label: 'Done',
			recorded: 'recorded the pipeline as failed',
		});
	});

	it.each<[string, PipelineJobCounts, string, string, string | null]>([
		[
			'batches are still going',
			{ 'ai.enrich': { RUNNING: 1 } },
			'waiting',
			'Waiting',
			null,
		],
		[
			'the summary job is queued',
			{ 'pipeline.finalize': { QUEUED: 1 } },
			'running',
			'Running',
			'Writing the summary',
		],
		[
			'the summary job is running',
			{ 'pipeline.finalize': { RUNNING: 1 } },
			'running',
			'Running',
			'Writing the summary',
		],
		[
			'the summary job dead-lettered (PIPE-11)',
			{ 'pipeline.finalize': { DEAD_LETTERED: 1 } },
			'failed',
			'Summary step failed',
			'The summary step failed. Until it is retried, the pipeline stays running and no new import can start.',
		],
	])(
		'WHEN the pipeline is RUNNING and %s THEN the summary stage says so',
		(_name, jobs, state, label, detail) => {
			const { summary } = derivePipelineStages(
				pipelineWith('RUNNING', { 'import.csv': { SUCCEEDED: 1 }, ...jobs }),
			);

			expect(summary).toMatchObject({ state, label, detail, recorded: null });
		},
	);
});

describe('derivePipelineStages: the import stage — PIPE-03', () => {
	it('WHEN the import is reading rows THEN it is running with "{n} rows read"', () => {
		const subject = pipelineWith('RUNNING', { 'import.csv': { RUNNING: 1 } });

		const { import: stage } = derivePipelineStages(
			subject,
			importOf(subject, { status: 'RUNNING', progress: { processed: 1500 } }),
		);

		expect(stage).toMatchObject({
			state: 'running',
			label: 'Running',
			detail: '1,500 rows read',
		});
	});

	it('WHEN the import succeeded THEN it shows imported and invalid', () => {
		const subject = pipelineWith('RUNNING', { 'import.csv': { SUCCEEDED: 1 } });

		const { import: stage } = derivePipelineStages(
			subject,
			importOf(subject, { status: 'SUCCEEDED' }),
		);

		expect(stage).toMatchObject({
			state: 'done',
			label: 'Done',
			detail: '118 imported, 2 invalid',
		});
	});

	it('WHEN the import dead-lettered as mostly invalid THEN it shows the hint', () => {
		const subject = pipelineWith('FAILED', {
			'import.csv': { DEAD_LETTERED: 1 },
		});

		const { import: stage } = derivePipelineStages(
			subject,
			importOf(subject, {
				status: 'DEAD_LETTERED',
				error: jobError('TERMINAL_FAILURE', {
					reason: 'IMPORT_MOSTLY_INVALID',
				}),
			}),
		);

		expect(stage).toMatchObject({
			state: 'failed',
			label: 'Failed',
			detail:
				'Most of the first rows are invalid: this is probably the wrong file.',
		});
	});

	it('WHEN an attempt failed and the import waits to run again THEN it reads Retrying', () => {
		const subject = pipelineWith('RUNNING', { 'import.csv': { QUEUED: 1 } });

		const { import: stage } = derivePipelineStages(
			subject,
			importOf(subject, {
				status: 'QUEUED',
				attempts: 1,
				error: jobError('ATTEMPT_FAILED'),
			}),
		);

		expect(stage).toMatchObject({
			state: 'waiting',
			label: 'Retrying',
			tone: 'retrying',
			detail: 'Attempt 1 failed: Timed out',
		});
	});

	it('WHEN no import job is given THEN its status comes from the pipeline’s counts, with no detail', () => {
		const { import: stage } = derivePipelineStages(
			pipelineWith('RUNNING', { 'import.csv': { RUNNING: 1 } }),
		);

		expect(stage).toMatchObject({
			job: null,
			state: 'running',
			label: 'Running',
			detail: null,
		});
	});

	it('WHEN the given job isn’t this pipeline’s import THEN it is ignored', () => {
		const subject = pipelineWith('RUNNING', { 'import.csv': { QUEUED: 1 } });

		const { import: stage } = derivePipelineStages(
			subject,
			job({ type: 'import.csv', status: 'SUCCEEDED' }),
		);

		expect(stage).toMatchObject({
			job: null,
			state: 'waiting',
			label: 'Waiting',
		});
	});
});

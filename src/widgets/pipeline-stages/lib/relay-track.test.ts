import { describe, expect, it } from 'vitest';

import type { Job } from '@/entities/job';
import type {
	Pipeline,
	PipelineJobCounts,
	PipelineStatus,
} from '@/entities/pipeline';

import { job, jobError, type JobFixture, pipeline } from '@/__tests__/fixtures';

import { derivePipelineStages } from './derive-pipeline-stages';
import { relayTrackOf, strongestSegment } from './relay-track';

function trackOf(
	status: PipelineStatus,
	jobs: PipelineJobCounts,
	importJob?: JobFixture<'import.csv'>,
) {
	const subject: Pipeline = pipeline({ status, jobs });
	const loaded: Job | undefined =
		importJob === undefined
			? undefined
			: job({
					type: 'import.csv',
					pipelineId: subject.id,
					...importJob,
					id: subject.importJobId,
				});
	return relayTrackOf(derivePipelineStages(subject, loaded));
}

const nodesOf = (track: ReturnType<typeof relayTrackOf>) => [
	track.stops.import.state,
	track.stops.enrich.state,
	track.stops.images.state,
	track.stops.summary.state,
];

const segmentsOf = (track: ReturnType<typeof relayTrackOf>) => [
	track.segments.importToEnrich,
	track.segments.importToImages,
	track.segments.enrichToSummary,
	track.segments.imagesToSummary,
];

describe('relayTrackOf: nodes', () => {
	it.each<{
		name: string;
		status: PipelineStatus;
		jobs: PipelineJobCounts;
		nodes: string[];
	}>([
		{
			name: 'the import is queued',
			status: 'RUNNING',
			jobs: { 'import.csv': { QUEUED: 1 } },
			nodes: ['waiting', 'waiting', 'waiting', 'waiting'],
		},
		{
			name: 'the import reads rows',
			status: 'RUNNING',
			jobs: { 'import.csv': { RUNNING: 1 } },
			nodes: ['running', 'waiting', 'waiting', 'waiting'],
		},
		{
			name: 'both batch stages run',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 2, RUNNING: 1 },
				'image.process': { RUNNING: 1 },
			},
			nodes: ['done', 'running', 'running', 'waiting'],
		},
		{
			name: 'images run and no AI batch has come yet',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { RUNNING: 2 },
			},
			nodes: ['done', 'waiting', 'running', 'waiting'],
		},
		{
			name: 'the summary is being written',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { RUNNING: 1 },
			},
			nodes: ['done', 'done', 'done', 'running'],
		},
		{
			name: 'the summary step failed',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { DEAD_LETTERED: 1 },
			},
			nodes: ['done', 'done', 'done', 'failed'],
		},
		{
			name: 'the pipeline completed',
			status: 'COMPLETED',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			nodes: ['done', 'done', 'done', 'done'],
		},
		{
			name: 'some batches failed and every image batch failed',
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 },
				'image.process': { DEAD_LETTERED: 2 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			nodes: ['done', 'done-with-errors', 'failed', 'done'],
		},
		{
			name: 'no product needed images',
			status: 'COMPLETED',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			nodes: ['done', 'done', 'nothing-to-do', 'done'],
		},
		{
			name: 'the import failed',
			status: 'FAILED',
			jobs: {
				'import.csv': { DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			nodes: ['failed', 'not-started', 'not-started', 'done'],
		},
		{
			name: 'the import was cancelled',
			status: 'FAILED',
			jobs: {
				'import.csv': { CANCELLED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			nodes: ['cancelled', 'not-started', 'not-started', 'done'],
		},
	])('WHEN $name THEN the nodes read $nodes', ({ status, jobs, nodes }) => {
		expect(nodesOf(trackOf(status, jobs))).toStrictEqual(nodes);
	});

	it('WHEN an attempt of the import failed and it waits to run again THEN its node moves, as its Retrying badge does', () => {
		const track = trackOf(
			'RUNNING',
			{ 'import.csv': { QUEUED: 1 } },
			{ status: 'QUEUED', attempts: 1, error: jobError('ATTEMPT_FAILED') },
		);

		expect(track.stops.import).toMatchObject({
			state: 'running',
			status: 'Retrying',
		});
	});
});

describe('relayTrackOf: segments', () => {
	it.each<{
		name: string;
		status: PipelineStatus;
		jobs: PipelineJobCounts;
		segments: string[];
	}>([
		{
			name: 'the import still reads rows',
			status: 'RUNNING',
			jobs: { 'import.csv': { RUNNING: 1 } },
			segments: ['pending', 'pending', 'pending', 'pending'],
		},
		{
			name: 'images run while AI enrichment waits for them',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { RUNNING: 2 },
			},
			segments: ['pending', 'moving', 'pending', 'pending'],
		},
		{
			name: 'the summary is being written',
			status: 'RUNNING',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 6 },
				'image.process': { SUCCEEDED: 3 },
				'pipeline.finalize': { RUNNING: 1 },
			},
			segments: ['done', 'done', 'moving', 'moving'],
		},
		{
			name: 'the pipeline completed with errors',
			status: 'COMPLETED_WITH_ERRORS',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 },
				'image.process': { DEAD_LETTERED: 2 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			segments: ['done', 'done', 'done', 'done'],
		},
		{
			name: 'no product needed images',
			status: 'COMPLETED',
			jobs: {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			segments: ['done', 'pending', 'done', 'pending'],
		},
		{
			name: 'the import failed',
			status: 'FAILED',
			jobs: {
				'import.csv': { DEAD_LETTERED: 1 },
				'pipeline.finalize': { SUCCEEDED: 1 },
			},
			segments: ['pending', 'pending', 'pending', 'pending'],
		},
	])(
		'WHEN $name THEN the segments read $segments',
		({ status, jobs, segments }) => {
			expect(segmentsOf(trackOf(status, jobs))).toStrictEqual(segments);
		},
	);

	it('WHEN shared lines join two segments THEN the stronger one draws them: moving over done over pending', () => {
		expect(strongestSegment('pending', 'done')).toBe('done');
		expect(strongestSegment('done', 'moving')).toBe('moving');
		expect(strongestSegment('pending', 'pending')).toBe('pending');
	});
});

describe('relayTrackOf: what each stop says', () => {
	it('WHEN batch stages run THEN the short status counts batches and the full one adds the stage’s line', () => {
		const track = trackOf('RUNNING', {
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 2, DEAD_LETTERED: 1, RUNNING: 1, QUEUED: 1 },
			'image.process': { SUCCEEDED: 1 },
		});

		expect(track.stops.enrich).toMatchObject({
			status: '3 of 5 batches',
			fullStatus: 'Running, 3 of 5 batches done, 1 failed',
		});
		expect(track.stops.images).toMatchObject({
			status: 'Done',
			fullStatus: 'Done, 1 of 1 batch done',
		});
	});

	it('WHEN AI batches keep coming while images run THEN the short status counts them so far, with no total', () => {
		const track = trackOf('RUNNING', {
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 1 },
			'image.process': { SUCCEEDED: 1, RUNNING: 1 },
		});

		expect(track.stops.enrich).toMatchObject({
			status: '1 batch so far',
			fullStatus: 'Running, 1 batch done so far',
		});
	});

	it('WHEN the track is named THEN the name holds every stage and its full status, in order', () => {
		const track = trackOf('COMPLETED_WITH_ERRORS', {
			'import.csv': { SUCCEEDED: 1 },
			'ai.enrich': { SUCCEEDED: 5, DEAD_LETTERED: 1 },
			'image.process': { SUCCEEDED: 3 },
			'pipeline.finalize': { SUCCEEDED: 1 },
		});

		expect(track.label).toBe(
			'Import: Done. AI enrichment: Done with errors, 6 of 6 batches done, 1 failed. Images: Done, 3 of 3 batches done. Summary: Done, recorded the pipeline as completed with errors.',
		);
	});

	it('WHEN the pipeline failed THEN the summary stop reads Done, its full status says what it recorded, and the failure stays on the import', () => {
		const track = trackOf('FAILED', {
			'import.csv': { DEAD_LETTERED: 1 },
			'pipeline.finalize': { SUCCEEDED: 1 },
		});

		expect(track.stops.import).toMatchObject({
			state: 'failed',
			status: 'Failed',
		});
		expect(track.stops.summary).toMatchObject({
			state: 'done',
			status: 'Done',
			fullStatus: 'Done, recorded the pipeline as failed',
		});
		expect(track.label).toBe(
			'Import: Failed. AI enrichment: Not started. Images: Not started. Summary: Done, recorded the pipeline as failed.',
		);
	});

	it.each<[string, PipelineJobCounts['pipeline.finalize'], string]>([
		['is still to come', undefined, 'Waiting'],
		['is being written', { RUNNING: 1 }, 'Running'],
		['step failed', { DEAD_LETTERED: 1 }, 'Summary step failed'],
	])(
		'WHEN the pipeline runs and its summary %s THEN the summary’s full status is its label alone',
		(_name, finalize, label) => {
			const track = trackOf('RUNNING', {
				'import.csv': { SUCCEEDED: 1 },
				'ai.enrich': { SUCCEEDED: 1 },
				...(finalize === undefined ? {} : { 'pipeline.finalize': finalize }),
			});

			expect(track.stops.summary).toMatchObject({
				status: label,
				fullStatus: label,
			});
		},
	);
});

import {
	deadLetterReason,
	type Job,
	JOB_DISPLAY_STATE_LABELS,
	JOB_DISPLAY_STATE_TONES,
	JOB_STATUSES,
	JOB_TYPE_LABELS,
	type JobStatus,
	jobStatusView,
	PIPELINE_BATCH_TYPES,
	type PipelineBatchType,
	progressView,
} from '@/entities/job';
import {
	type BatchStageCounts,
	countBatchStage,
	type FinalPipelineStatus,
	isPipelineFinal,
	isSummaryStepFailed,
	type Pipeline,
	type PipelineJobCounts,
	pipelineStatusView,
} from '@/entities/pipeline';

import { formatCount } from '@/shared/lib';
import type { BadgeTone } from '@/shared/ui';

import { PIPELINE_STAGES_COPY as COPY } from '../config/pipeline-stages-copy';

export type PipelineStageState =
	| 'waiting'
	| 'running'
	| 'done'
	| 'done-with-errors'
	| 'failed'
	| 'cancelled'
	| 'nothing-to-do'
	| 'not-started';

type StageView = {
	title: string;
	state: PipelineStageState;
	label: string;
	tone: BadgeTone;
	detail: string | null;
};

export type ImportStage = StageView & {
	key: 'import';
	job: Job | null;
};

export type BatchStageKey = 'enrich' | 'images';

export type BatchStage = StageView & {
	key: BatchStageKey;
	counts: BatchStageCounts | null;
	percent: number | null;
	note: string | null;
	retriedAfterFinish: boolean;
};

export type SummaryStage = StageView & {
	key: 'summary';
};

export type PipelineStage = ImportStage | BatchStage | SummaryStage;

export type DerivedPipelineStages = {
	import: ImportStage;
	enrich: BatchStage;
	images: BatchStage;
	summary: SummaryStage;
};

const BATCH_TYPES = {
	enrich: 'ai.enrich',
	images: 'image.process',
} as const satisfies Record<BatchStageKey, PipelineBatchType>;

const IMPORT_STATES: Record<JobStatus, PipelineStageState> = {
	QUEUED: 'waiting',
	RUNNING: 'running',
	SUCCEEDED: 'done',
	DEAD_LETTERED: 'failed',
	CANCELLED: 'cancelled',
};

const FINAL_STATES: Record<FinalPipelineStatus, PipelineStageState> = {
	COMPLETED: 'done',
	COMPLETED_WITH_ERRORS: 'done-with-errors',
	FAILED: 'failed',
};

type StageBadge = { label: string; tone: BadgeTone };

const jobStateBadge = (
	state: 'waiting' | 'running' | 'done' | 'failed',
): StageBadge => ({
	label: JOB_DISPLAY_STATE_LABELS[state],
	tone: JOB_DISPLAY_STATE_TONES[state],
});

const BATCH_VIEWS = {
	waiting: jobStateBadge('waiting'),
	running: jobStateBadge('running'),
	done: jobStateBadge('done'),
	'done-with-errors': {
		label: COPY.doneWithErrors,
		tone: 'completed-with-errors',
	},
	failed: jobStateBadge('failed'),
	'nothing-to-do': { label: COPY.nothingToDo, tone: 'neutral' },
	'not-started': { label: COPY.notStarted, tone: 'neutral' },
} as const satisfies Partial<Record<PipelineStageState, StageBadge>>;

function soleStatus(
	byStatus: PipelineJobCounts[keyof PipelineJobCounts],
): JobStatus | null {
	if (byStatus === undefined) return null;
	return JOB_STATUSES.find((status) => (byStatus[status] ?? 0) > 0) ?? null;
}

function importDetail(job: Job): string | null {
	if (job.type === 'import.csv' && job.status === 'SUCCEEDED') {
		if (job.result === null) return null;
		const { imported, invalid } = job.result;
		return `${formatCount(imported)} imported, ${formatCount(invalid)} invalid`;
	}

	if (job.status === 'DEAD_LETTERED') {
		const reason = deadLetterReason(job);
		return reason?.hint ?? reason?.label ?? null;
	}

	const view = jobStatusView(job);
	if (view.state === 'retrying') return view.detail;

	const progress = progressView(job);
	return progress.kind === 'none' ? view.detail : progress.label;
}

function deriveImportStage(
	pipeline: Pipeline,
	importJob: Job | null | undefined,
): ImportStage {
	const title = JOB_TYPE_LABELS['import.csv'];
	const job =
		importJob != null && importJob.id === pipeline.importJobId
			? importJob
			: null;
	const status = job?.status ?? soleStatus(pipeline.jobs['import.csv']);

	if (status === null) {
		return {
			key: 'import',
			title,
			job,
			state: 'waiting',
			...BATCH_VIEWS.waiting,
			detail: null,
		};
	}

	const { label, tone } = jobStatusView(
		job ?? {
			status,
			error: null,
			cancelRequested: false,
			attempts: 0,
			maxAttempts: 0,
		},
	);

	return {
		key: 'import',
		title,
		job,
		state: Object.hasOwn(IMPORT_STATES, status)
			? IMPORT_STATES[status]
			: 'waiting',
		label,
		tone,
		detail: job === null ? null : importDetail(job),
	};
}

// The import writes all of its batches at once: once any shows, an absent key had nothing to do.
// AI batches that image batches hand on later are deriveEnrichStage's to wait for.
function absentBatchState(
	pipeline: Pipeline,
): 'waiting' | 'nothing-to-do' | 'not-started' {
	if (pipeline.status === 'FAILED') return 'not-started';
	if (isPipelineFinal(pipeline.status)) return 'nothing-to-do';

	const { jobs } = pipeline;
	const importStatus = soleStatus(jobs['import.csv']);
	const fannedOut =
		importStatus === 'SUCCEEDED' ||
		PIPELINE_BATCH_TYPES.some((type) => jobs[type] !== undefined);

	if (fannedOut) return 'nothing-to-do';
	if (importStatus === 'DEAD_LETTERED' || importStatus === 'CANCELLED') {
		return 'not-started';
	}
	return 'waiting';
}

const ABSENT_DETAILS = {
	waiting: () => COPY.waitingForImport,
	'nothing-to-do': (key: BatchStageKey) => COPY.nothingToDoDetail[key],
	'not-started': () => COPY.notStartedDetail,
} as const;

function withFailed(line: string, failed: number): string {
	return failed > 0 ? `${line}, ${formatCount(failed)} failed` : line;
}

function batchesLine({ done, total, failed }: BatchStageCounts): string {
	const noun = total === 1 ? 'batch' : 'batches';
	return withFailed(
		`${formatCount(done)} of ${formatCount(total)} ${noun} done`,
		failed,
	);
}

function batchesSoFarLine({ done, failed }: BatchStageCounts): string {
	const noun = done === 1 ? 'batch' : 'batches';
	return withFailed(`${formatCount(done)} ${noun} done so far`, failed);
}

const hasBatches = (counts: BatchStageCounts): boolean =>
	counts.present && counts.total > 0;

function deriveBatchStage(pipeline: Pipeline, key: BatchStageKey): BatchStage {
	const type = BATCH_TYPES[key];
	const title = JOB_TYPE_LABELS[type];
	const counts = countBatchStage(pipeline.jobs, type);

	if (!hasBatches(counts)) {
		const state = absentBatchState(pipeline);
		return {
			key,
			title,
			state,
			...BATCH_VIEWS[state],
			detail: ABSENT_DETAILS[state](key),
			counts: null,
			percent: null,
			note: null,
			retriedAfterFinish: false,
		};
	}

	const unfinished = counts.running + counts.waiting > 0;
	const state = unfinished
		? 'running'
		: counts.failed === 0
			? 'done'
			: counts.failed === counts.total
				? 'failed'
				: 'done-with-errors';

	return {
		key,
		title,
		state,
		...BATCH_VIEWS[state],
		detail: batchesLine(counts),
		counts,
		percent: Math.floor((counts.done / counts.total) * 100),
		note: null,
		retriedAfterFinish: unfinished && isPipelineFinal(pipeline.status),
	};
}

// An image batch hands its products on before it succeeds. Once the pipeline is final or its
// summary job exists, no job holds its place to hand on: an image batch still going is a retry.
function imagesHandingOn({ status, jobs }: Pipeline): boolean {
	if (isPipelineFinal(status) || jobs['pipeline.finalize'] !== undefined) {
		return false;
	}
	const { running, waiting } = countBatchStage(jobs, BATCH_TYPES.images);
	return running + waiting > 0;
}

function enrichWhileImagesRun(pipeline: Pipeline): BatchStage {
	const counts = countBatchStage(pipeline.jobs, BATCH_TYPES.enrich);
	const stage = {
		key: 'enrich',
		title: JOB_TYPE_LABELS[BATCH_TYPES.enrich],
		percent: null,
		note: null,
		retriedAfterFinish: false,
	} as const;

	if (!hasBatches(counts)) {
		return {
			...stage,
			state: 'waiting',
			...BATCH_VIEWS.waiting,
			detail: COPY.waitingForImages,
			counts: null,
		};
	}

	return {
		...stage,
		state: 'running',
		...BATCH_VIEWS.running,
		detail: batchesSoFarLine(counts),
		counts,
	};
}

function deriveEnrichStage(pipeline: Pipeline): BatchStage {
	const stage = imagesHandingOn(pipeline)
		? enrichWhileImagesRun(pipeline)
		: deriveBatchStage(pipeline, 'enrich');

	if (countBatchStage(pipeline.jobs, BATCH_TYPES.images).failed === 0) {
		return stage;
	}
	// A failed image batch's products needed enriching: "Nothing to do" would say none did.
	return stage.state === 'nothing-to-do'
		? {
				...stage,
				state: 'not-started',
				...BATCH_VIEWS['not-started'],
				detail: COPY.failedImagesNotEnriched,
			}
		: { ...stage, note: COPY.failedImagesNotEnriched };
}

function deriveSummaryStage(pipeline: Pipeline): SummaryStage {
	const title = JOB_TYPE_LABELS['pipeline.finalize'];
	const { status, jobs } = pipeline;

	if (isPipelineFinal(status)) {
		return {
			key: 'summary',
			title,
			state: FINAL_STATES[status],
			...pipelineStatusView(status),
			detail: null,
		};
	}

	const finalize = countBatchStage(jobs, 'pipeline.finalize');

	if (isSummaryStepFailed(pipeline)) {
		return {
			key: 'summary',
			title,
			state: 'failed',
			label: COPY.summaryFailed,
			tone: 'failed',
			detail: COPY.summaryFailedDetail,
		};
	}

	if (finalize.running + finalize.waiting > 0) {
		return {
			key: 'summary',
			title,
			state: 'running',
			...BATCH_VIEWS.running,
			detail: COPY.writingSummary,
		};
	}

	return {
		key: 'summary',
		title,
		state: 'waiting',
		...BATCH_VIEWS.waiting,
		detail: null,
	};
}

export function derivePipelineStages(
	pipeline: Pipeline,
	importJob?: Job | null,
): DerivedPipelineStages {
	return {
		import: deriveImportStage(pipeline, importJob),
		enrich: deriveEnrichStage(pipeline),
		images: deriveBatchStage(pipeline, 'images'),
		summary: deriveSummaryStage(pipeline),
	};
}

import {
	type BatchStageCounts,
	isUnfinished,
	type PipelineEnrichSummary,
	type PipelineSummary,
} from '@/entities/pipeline';

import type { BatchStage, ImportStage } from './derive-pipeline-stages';

export type StageDetailsScope = 'live' | 'beyond-record' | 'none';

type RecordedBatches = Pick<PipelineEnrichSummary, 'batches' | 'failedBatches'>;

// The summary counts a batch failed when it didn't succeed, as countBatchStage does; a retry since
// moves the live counts away from it, and then they are worth showing.
function matchesRecord(
	counts: BatchStageCounts | null,
	recorded: RecordedBatches,
): boolean {
	if (counts === null) return recorded.batches === 0;
	return (
		!isUnfinished(counts) &&
		counts.total === recorded.batches &&
		counts.failed === recorded.failedBatches
	);
}

export function batchLinesBeyondRecord(stage: BatchStage): readonly string[] {
	return stage.state === 'not-started' && stage.detail !== null
		? [stage.detail, ...stage.notes]
		: stage.notes;
}

export function importDetailsScope(
	stage: ImportStage,
	record: PipelineSummary | null,
	jobAtHand: boolean,
): StageDetailsScope {
	if (record?.import == null || stage.state !== 'done') return 'live';
	return record.import.invalid > 0 && jobAtHand ? 'beyond-record' : 'none';
}

export function batchDetailsScope(
	stage: BatchStage,
	record: PipelineSummary | null,
): StageDetailsScope {
	if (record === null || !matchesRecord(stage.counts, record[stage.key])) {
		return 'live';
	}
	return batchLinesBeyondRecord(stage).length > 0 ? 'beyond-record' : 'none';
}

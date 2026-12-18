import { PIPELINE_BATCH_TYPES } from '@/entities/job';
import {
	countBatchStage,
	isUnfinished,
	type Pipeline,
} from '@/entities/pipeline';

type CurrentPipeline = {
	pipeline: Pipeline | null;
	isRunning: boolean;
};

// A batch retried after its pipeline finished moves the counts but never puts the status back.
export function areProductsProcessing({
	pipeline,
	isRunning,
}: CurrentPipeline): boolean {
	if (isRunning) return true;
	if (pipeline === null) return false;

	return PIPELINE_BATCH_TYPES.some((type) =>
		isUnfinished(countBatchStage(pipeline.jobs, type)),
	);
}

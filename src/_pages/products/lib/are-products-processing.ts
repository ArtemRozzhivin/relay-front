import type { JobType } from '@/entities/job';
import { countBatchStage, type Pipeline } from '@/entities/pipeline';

const PRODUCT_BATCH_TYPES: readonly JobType[] = ['ai.enrich', 'image.process'];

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

	return PRODUCT_BATCH_TYPES.some((type) => {
		const { running, waiting } = countBatchStage(pipeline.jobs, type);
		return running + waiting > 0;
	});
}

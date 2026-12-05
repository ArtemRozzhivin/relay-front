/** The import's counts; `null` in the summary when the import didn't succeed. */
export type PipelineImportSummary = {
	rows: number;
	imported: number;
	invalid: number;
};

/**
 * A batch stage at the moment the pipeline finished. `failedBatches` counts the
 * batches not `SUCCEEDED` then; the product counts come only from batches that
 * succeeded (`relay-api/src/jobs/handlers/pipeline-finalize/pipeline-summary.ts:30-47`).
 */
type PipelineBatchSummary = {
	batches: number;
	failedBatches: number;
};

export type PipelineEnrichSummary = PipelineBatchSummary & {
	enriched: number;
	failed: number;
};

export type PipelineImagesSummary = PipelineBatchSummary & {
	processed: number;
	failed: number;
};

/**
 * What a pipeline did, written once by its `pipeline.finalize` job
 * (`docs/relay/api.md` §4; `relay-api/src/jobs/jobs.responses.ts:88-99`). A
 * record of the run: retrying a batch afterwards doesn't change it.
 */
export type PipelineSummary = {
	import: PipelineImportSummary | null;
	enrich: PipelineEnrichSummary;
	images: PipelineImagesSummary;
};

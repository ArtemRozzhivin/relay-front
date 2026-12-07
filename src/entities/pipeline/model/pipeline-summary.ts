export type PipelineImportSummary = {
	rows: number;
	imported: number;
	invalid: number;
};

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

export type PipelineSummary = {
	import: PipelineImportSummary | null;
	enrich: PipelineEnrichSummary;
	images: PipelineImagesSummary;
};

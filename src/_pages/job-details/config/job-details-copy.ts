const COUNT_FORMAT = new Intl.NumberFormat('en-US');

export const JOB_DETAILS_COPY = {
	allJobs: 'All jobs',
	loading: 'Loading job…',
	notFoundTitle: 'Job not found',
	details: 'Details',
	result: 'Result',
	input: 'Input',
	attempts: 'Attempts',
	created: 'Created',
	latestStart: 'Latest start',
	finished: 'Finished',
	took: 'Took',
	aiCost: 'AI cost (estimate)',
	aiTokens: 'AI tokens',
	pipeline: 'Pipeline',
	viewPipeline: 'View pipeline',
	reference: 'Reference',
	copyReference: 'Copy reference',
	pipelineFailedWarning:
		"This import's pipeline failed, so retrying saves the products but starts no batches.",
	pipelineMayHaveFailedWarning:
		"If this import's pipeline failed, retrying saves the products but starts no batches.",
	startNewImport: 'Start a new import',
	startNewImportSuffix: ' instead.',
} as const;

export const tokensLabel = (tokensIn: number, tokensOut: number): string =>
	`${COUNT_FORMAT.format(tokensIn)} in · ${COUNT_FORMAT.format(tokensOut)} out`;

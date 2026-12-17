export const PIPELINE_STAGES_COPY = {
	listLabel: 'Pipeline stages',
	doneWithErrors: 'Done with errors',
	nothingToDo: 'Nothing to do',
	notStarted: 'Not started',
	waitingForImport: 'Waiting for the import',
	waitingForImages:
		'Waiting for images. Products with a photo are enriched once it is made.',
	failedImagesNotEnriched:
		'Products from a failed image batch weren’t enriched.',
	notStartedDetail: 'The import didn’t finish, so no batches were handed out.',
	nothingToDoDetail: {
		enrich: 'No products needed enriching',
		images: 'No products needed images',
	},
	retriedAfterFinish:
		'A batch retried after the pipeline finished is still going. The pipeline’s status and summary won’t change.',
	writingSummary: 'Writing the summary',
	summaryFailed: 'Summary step failed',
	summaryFailedDetail:
		'The summary step failed. Until it is retried, the pipeline stays running and no new import can start.',
	finishingImport: 'Finishing import…',
	progressLabel: (stage: string) => `${stage} progress`,
} as const;

export const PIPELINE_STAGES_COPY = {
	listLabel: 'Pipeline stages',
	detailsLabel: 'Stage details',
	doneWithErrors: 'Done with errors',
	nothingToDo: 'Nothing to do',
	notStarted: 'Not started',
	waitingForImport: 'Waiting for the import',
	waitingForImages:
		'Waiting for images. A product with a photo is enriched once its image is tried.',
	failedImagesNotEnriched:
		'Products from a failed image batch weren’t enriched.',
	notStartedDetail: 'The import didn’t finish, so no batches were handed out.',
	nothingToDoDetail: {
		enrich: 'No products needed enriching',
		images: 'No products needed images',
	},
	retriedAfterFinish:
		'A batch retried after the pipeline finished is still going. The pipeline’s status and summary won’t change.',
	batchNoun: { one: 'batch', other: 'batches' },
	writingSummary: 'Writing the summary',
	summaryFailed: 'Summary step failed',
	summaryFailedDetail:
		'The summary step failed. Until it is retried, the pipeline stays running and no new import can start.',
	finishingImport: 'Finishing import…',
	progressLabel: (stage: string) => `${stage} progress`,
	trackBatches: (done: string, total: string, noun: string) =>
		`${done} of ${total} ${noun}`,
	trackBatchesSoFar: (done: string, noun: string) => `${done} ${noun} so far`,
	trackStopLabel: (stage: string, status: string) => `${stage}: ${status}.`,
} as const;

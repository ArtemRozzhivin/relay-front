export type ImportRetryWarningKind =
	'pipeline-failed' | 'pipeline-may-have-failed';

export const IMPORT_RETRY_WARNINGS: Record<ImportRetryWarningKind, string> = {
	'pipeline-failed':
		"This import's pipeline failed, so retrying saves the products but starts no batches.",
	'pipeline-may-have-failed':
		"If this import's pipeline failed, retrying saves the products but starts no batches.",
};

export const START_NEW_IMPORT_COPY = {
	link: 'Start a new import',
	suffix: ' instead.',
} as const;

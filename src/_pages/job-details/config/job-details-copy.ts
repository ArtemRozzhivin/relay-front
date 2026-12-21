import { formatCount } from '@/shared/lib';

export const JOB_DETAILS_COPY = {
	loading: 'Loading job…',
	notFoundTitle: 'Job not found',
	details: 'Details',
	whatWentWrong: 'What went wrong',
	progress: 'Progress',
	awaitingProgress: 'Waiting for the first report…',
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
} as const;

export const tokensLabel = (tokensIn: number, tokensOut: number): string =>
	`${formatCount(tokensIn)} in, ${formatCount(tokensOut)} out`;

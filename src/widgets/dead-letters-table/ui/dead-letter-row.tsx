'use client';

import { type JSX, memo, type ReactNode } from 'react';

import { RetryJobButton } from '@/features/retry-job';

import {
	AttemptsLabel,
	type Job,
	JobErrorMessage,
	JobTypeLabel,
	jobTypeNoun,
} from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { formatRelativeTime, RELATIVE_TIME_REFRESH_MS } from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';
import { RelativeTime, TableCell, TableRow, Text, TextLink } from '@/shared/ui';

const VIEW_PIPELINE = 'View pipeline';

type DeadLetterRowProps = {
	job: Job;
	// The function, not its element: a new element each render would defeat memo.
	retryWarning?: (job: Job) => ReactNode | undefined;
	showPipelineLink?: boolean;
};

export const DeadLetterRow = memo(function DeadLetterRow({
	job,
	retryWarning,
	showPipelineLink = true,
}: DeadLetterRowProps): JSX.Element {
	// The row's name for screen readers says how long ago it failed.
	useNow(RELATIVE_TIME_REFRESH_MS);
	const failedWhen =
		job.finishedAt === null ? '' : ` ${formatRelativeTime(job.finishedAt)}`;
	const rowName = `the ${jobTypeNoun(job.type)}${failedWhen === '' ? '' : ` that failed${failedWhen}`}`;

	return (
		<TableRow>
			<TableCell className="align-top">
				<TextLink
					href={ROUTING_PATH.JOB_DETAILS(job.id)}
					underline="hover"
					tone="ink"
				>
					<JobTypeLabel type={job.type} className="font-medium" />
					<span className="sr-only">{`, failed${failedWhen}`}</span>
				</TextLink>
			</TableCell>
			<TableCell className="max-w-md min-w-64 align-top whitespace-normal">
				<JobErrorMessage job={job} variant="compact" />
			</TableCell>
			<TableCell className="align-top">
				<AttemptsLabel job={job} className="text-muted-foreground" />
			</TableCell>
			<TableCell className="align-top">
				{job.finishedAt === null ? null : (
					<RelativeTime
						iso={job.finishedAt}
						className="text-muted-foreground"
					/>
				)}
			</TableCell>
			{showPipelineLink ? (
				<TableCell className="align-top">
					{job.pipelineId === null ? null : (
						<Text as="span">
							<TextLink
								href={ROUTING_PATH.PIPELINE_DETAILS(job.pipelineId)}
								underline="hover"
							>
								{VIEW_PIPELINE}
								<span className="sr-only">{` for ${rowName}`}</span>
							</TextLink>
						</Text>
					)}
				</TableCell>
			) : null}
			<TableCell className="align-top">
				{/* Pulled up to centre on the first line of text, which the other cells align to. */}
				<RetryJobButton
					job={job}
					warning={retryWarning?.(job)}
					context={rowName}
					variant="compact"
					className="-my-1.5 flex-nowrap"
				/>
			</TableCell>
		</TableRow>
	);
});

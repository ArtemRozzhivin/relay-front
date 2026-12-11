'use client';

import { type JSX, memo, type ReactNode } from 'react';

import { RetryJobButton } from '@/features/retry-job';

import {
	AttemptsLabel,
	deadLetterReason,
	type Job,
	JobTypeLabel,
	jobTypeLabel,
} from '@/entities/job';

import { referenceErrorMessage, ROUTING_PATH } from '@/shared/config';
import { formatRelativeTime, RELATIVE_TIME_REFRESH_MS } from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';
import { RelativeTime, TableCell, TableRow, Text, TextLink } from '@/shared/ui';

const VIEW_PIPELINE = 'View pipeline';

function FailureReason({ job }: { job: Job }): JSX.Element | null {
	const { error } = job;
	if (error === null) return null;

	const reason = deadLetterReason(job);
	// Only the dead-letter codes this build knows carry a message written for the owner.
	if (reason === null) {
		return <Text>{referenceErrorMessage(job.correlationId)}</Text>;
	}

	return (
		<div className="flex flex-col gap-1">
			<Text className="font-medium">{reason.label}</Text>
			{reason.hint !== null ? (
				<Text className="font-medium">{reason.hint}</Text>
			) : null}
			<Text variant="secondary" className="break-words whitespace-pre-line">
				{error.message}
			</Text>
		</div>
	);
}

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
	const rowName = `the ${jobTypeLabel(job.type)} job${failedWhen === '' ? '' : ` that failed${failedWhen}`}`;

	return (
		<TableRow>
			<TableCell className="align-top">
				<TextLink href={ROUTING_PATH.JOB_DETAILS(job.id)} underline="hover">
					<JobTypeLabel type={job.type} className="text-primary-text" />
					<span className="sr-only">{`, failed${failedWhen}`}</span>
				</TextLink>
			</TableCell>
			<TableCell className="max-w-md min-w-64 align-top whitespace-normal">
				<FailureReason job={job} />
			</TableCell>
			<TableCell className="align-top">
				<AttemptsLabel job={job} />
			</TableCell>
			<TableCell className="align-top">
				{job.finishedAt === null ? null : <RelativeTime iso={job.finishedAt} />}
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
				<RetryJobButton
					job={job}
					warning={retryWarning?.(job)}
					context={rowName}
				/>
			</TableCell>
		</TableRow>
	);
});

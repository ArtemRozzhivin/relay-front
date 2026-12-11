'use client';

import type { JSX, ReactNode } from 'react';

import { RetryJobButton } from '@/features/retry-job';

import {
	AttemptsLabel,
	deadLetterReason,
	type Job,
	JobTypeLabel,
	jobTypeLabel,
} from '@/entities/job';

import { referenceErrorMessage, ROUTING_PATH } from '@/shared/config';
import { formatDateTime, formatRelativeTime } from '@/shared/lib';
import {
	TableCell,
	TableRow,
	Text,
	TextLink,
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/shared/ui';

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

function FailedAt({ iso }: { iso: string | null }): JSX.Element | null {
	if (iso === null) return null;

	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Text as="span" tabIndex={0}>
					<time dateTime={iso}>{formatRelativeTime(iso)}</time>
				</Text>
			</TooltipTrigger>
			<TooltipContent>{formatDateTime(iso)}</TooltipContent>
		</Tooltip>
	);
}

type DeadLetterRowProps = {
	job: Job;
	retryWarning?: ReactNode;
	showPipelineLink?: boolean;
};

export function DeadLetterRow({
	job,
	retryWarning,
	showPipelineLink = true,
}: DeadLetterRowProps): JSX.Element {
	const failedAgo =
		job.finishedAt === null
			? ''
			: ` that failed ${formatRelativeTime(job.finishedAt)}`;
	const rowName = `the ${jobTypeLabel(job.type)} job${failedAgo}`;

	return (
		<TableRow>
			<TableCell className="align-top">
				<TextLink href={ROUTING_PATH.JOB_DETAILS(job.id)} underline="hover">
					<JobTypeLabel type={job.type} className="text-primary-text" />
				</TextLink>
			</TableCell>
			<TableCell className="max-w-md min-w-64 align-top whitespace-normal">
				<FailureReason job={job} />
			</TableCell>
			<TableCell className="align-top">
				<AttemptsLabel job={job} />
			</TableCell>
			<TableCell className="align-top">
				<FailedAt iso={job.finishedAt} />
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
				<RetryJobButton job={job} warning={retryWarning} context={rowName} />
			</TableCell>
		</TableRow>
	);
}

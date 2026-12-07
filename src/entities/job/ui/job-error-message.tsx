import type { JSX } from 'react';

import { referenceErrorMessage } from '@/shared/config';
import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

import { deadLetterReason, jobStatusView } from '../lib';
import type { Job } from '../model/job';

type JobErrorMessageProps = {
	job: Pick<
		Job,
		| 'status'
		| 'error'
		| 'cancelRequested'
		| 'attempts'
		| 'maxAttempts'
		| 'correlationId'
	>;
	className?: string;
};

export function JobErrorMessage({
	job,
	className,
}: JobErrorMessageProps): JSX.Element | null {
	const status = jobStatusView(job);

	if (status.state === 'retrying' && status.detail !== null) {
		return (
			<Text className={cn('break-words whitespace-pre-line', className)}>
				{status.detail}
			</Text>
		);
	}

	if (job.status !== 'DEAD_LETTERED' || job.error === null) return null;

	const reason = deadLetterReason(job);

	// Only the job error codes this build knows carry a message written for the owner.
	if (reason === null) {
		return (
			<Text className={className}>
				{referenceErrorMessage(job.correlationId)}
			</Text>
		);
	}

	return (
		<div className={cn('flex flex-col gap-1', className)}>
			<Text className="font-medium text-destructive-text">{reason.label}</Text>
			<Text variant="secondary">{reason.meaning}</Text>
			{reason.hint !== null ? (
				<Text className="font-medium">{reason.hint}</Text>
			) : null}
			<Text className="mt-1 border-l-2 border-border pl-3 break-words whitespace-pre-line">
				{job.error.message}
			</Text>
		</div>
	);
}

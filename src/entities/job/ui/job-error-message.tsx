import type { JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { referenceErrorMessage } from '@/shared/config';
import { cn } from '@/shared/lib';
import { Text } from '@/shared/ui';

import { deadLetterReason, jobStatusView } from '../lib';
import type { Job } from '../model/job';

const reasonLabelVariants = cva('font-medium', {
	variants: {
		variant: { full: 'text-destructive-text', compact: '' },
	},
	defaultVariants: { variant: 'full' },
});

const errorTextVariants = cva('break-words whitespace-pre-line', {
	variants: {
		variant: {
			full: 'mt-1 border-l-2 border-border pl-3',
			compact: 'text-muted-foreground',
		},
	},
	defaultVariants: { variant: 'full' },
});

type JobErrorMessageProps = {
	variant?: NonNullable<VariantProps<typeof errorTextVariants>['variant']>;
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
	variant = 'full',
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
			<Text className={reasonLabelVariants({ variant })}>{reason.label}</Text>
			{/* A list row's tab or column already says what its reason means. */}
			{variant === 'full' ? (
				<Text variant="secondary">{reason.meaning}</Text>
			) : null}
			{reason.hint !== null ? (
				<Text className="font-medium">{reason.hint}</Text>
			) : null}
			<Text className={errorTextVariants({ variant })}>
				{job.error.message}
			</Text>
		</div>
	);
}

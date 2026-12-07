import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Badge, Text } from '@/shared/ui';

import { jobStatusView } from '../lib';
import type { Job } from '../model/job';

type JobStatusBadgeProps = {
	job: Pick<
		Job,
		'status' | 'error' | 'cancelRequested' | 'attempts' | 'maxAttempts'
	>;
	showDetail?: boolean;
	className?: string;
};

export function JobStatusBadge({
	job,
	showDetail = true,
	className,
}: JobStatusBadgeProps): JSX.Element {
	const { label, tone, detail } = jobStatusView(job);

	return (
		<span className={cn('inline-flex flex-col items-start gap-1', className)}>
			<Badge tone={tone}>{label}</Badge>
			{showDetail && detail !== null ? (
				<Text
					as="span"
					size="xs"
					variant="secondary"
					className="break-words whitespace-normal"
				>
					{detail}
				</Text>
			) : null}
		</span>
	);
}

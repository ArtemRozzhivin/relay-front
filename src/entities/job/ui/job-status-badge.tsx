import type { JSX } from 'react';

import { StatusBadge } from '@/shared/ui';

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
		<StatusBadge
			label={label}
			tone={tone}
			detail={showDetail ? detail : null}
			className={className}
		/>
	);
}

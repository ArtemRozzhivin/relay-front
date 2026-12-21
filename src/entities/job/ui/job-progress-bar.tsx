import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Progress, Text } from '@/shared/ui';

import { JOB_PROGRESS_LABEL } from '../config/job-labels';
import { progressView } from '../lib';
import type { Job } from '../model/job';
import { isJobFinal } from '../model/job-status';

type JobProgressBarProps = {
	job: Pick<Job, 'type' | 'status' | 'progress'>;
	bar?: 'always' | 'while-moving';
	className?: string;
};

export function JobProgressBar({
	job,
	bar = 'always',
	className,
}: JobProgressBarProps): JSX.Element | null {
	const view = progressView(job);
	if (view.kind === 'none') return null;
	const isFinal = isJobFinal(job.status);
	const tone = isFinal ? 'quiet' : 'signal';
	const showsBar = !isFinal || bar === 'always';

	return (
		<div className={cn('flex min-w-0 flex-col gap-1', className)}>
			<div className="flex min-w-0 items-center gap-3">
				{showsBar && view.kind === 'determinate' ? (
					<Progress
						value={view.value}
						tone={tone}
						aria-label={JOB_PROGRESS_LABEL}
						aria-valuetext={view.label}
						className="flex-1"
					/>
				) : null}
				{showsBar && view.kind === 'indeterminate' ? (
					<Progress
						tone={tone}
						aria-label={JOB_PROGRESS_LABEL}
						aria-valuetext={view.label}
						className="flex-1"
					/>
				) : null}
				<Text
					as="span"
					size="xs"
					variant="secondary"
					className="shrink-0 tabular-nums"
				>
					{view.label}
				</Text>
			</div>
			{view.message !== null ? (
				<Text
					as="span"
					size="xs"
					variant="secondary"
					className="break-words whitespace-normal"
				>
					{view.message}
				</Text>
			) : null}
		</div>
	);
}

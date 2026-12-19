'use client';

import { type JSX, memo, type MouseEvent, useRef } from 'react';

import {
	AttemptsLabel,
	type Job,
	JobProgressBar,
	JobStatusBadge,
	jobStatusView,
	JobTypeLabel,
	jobTypeNoun,
} from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { formatRelativeTime, RELATIVE_TIME_REFRESH_MS } from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';
import {
	RelativeTime,
	rowActivation,
	TableCell,
	TableRow,
	Text,
	TextLink,
} from '@/shared/ui';

const VIEW_PIPELINE = 'View pipeline';

type JobRowProps = {
	job: Job;
};

export const JobRow = memo(function JobRow({ job }: JobRowProps): JSX.Element {
	const jobLinkRef = useRef<HTMLAnchorElement>(null);
	const href = ROUTING_PATH.JOB_DETAILS(job.id);
	// The links' hidden text below says how long ago too.
	useNow(RELATIVE_TIME_REFRESH_MS);

	const openJob = (event: MouseEvent<HTMLTableRowElement>): void => {
		const activation = rowActivation(event);
		if (activation === 'none') return;
		// The link's click() carries no modifier, so it would replace the list in this tab.
		if (activation === 'new-tab') {
			window.open(href, '_blank', 'noopener');
			return;
		}
		jobLinkRef.current?.click();
	};

	return (
		<TableRow className="cursor-pointer" onClick={openJob} onAuxClick={openJob}>
			<TableCell>
				<TextLink ref={jobLinkRef} href={href} underline="hover" tone="ink">
					<JobTypeLabel type={job.type} className="font-medium" />
					<span className="sr-only">
						{`, ${jobStatusView(job).label}, created ${formatRelativeTime(job.createdAt)}`}
					</span>
				</TextLink>
			</TableCell>
			<TableCell>
				<JobStatusBadge job={job} className="max-w-xs" />
			</TableCell>
			<TableCell>
				<JobProgressBar
					job={job}
					bar="while-moving"
					className="max-w-xs min-w-40"
				/>
			</TableCell>
			<TableCell>
				<AttemptsLabel job={job} className="text-muted-foreground" />
			</TableCell>
			<TableCell>
				<RelativeTime iso={job.createdAt} className="text-muted-foreground" />
			</TableCell>
			<TableCell>
				{job.pipelineId === null ? null : (
					<Text as="span">
						<TextLink
							href={ROUTING_PATH.PIPELINE_DETAILS(job.pipelineId)}
							underline="hover"
						>
							{VIEW_PIPELINE}
							<span className="sr-only">
								{` for the ${jobTypeNoun(job.type)} created ${formatRelativeTime(job.createdAt)}`}
							</span>
						</TextLink>
					</Text>
				)}
			</TableCell>
		</TableRow>
	);
});

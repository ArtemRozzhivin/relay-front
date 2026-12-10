'use client';

import { type JSX, type MouseEvent, useRef } from 'react';
import Link from 'next/link';

import {
	AttemptsLabel,
	type Job,
	JobProgressBar,
	JobStatusBadge,
	JobTypeLabel,
	jobTypeLabel,
} from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { formatDateTime, formatRelativeTime } from '@/shared/lib';
import {
	TableCell,
	TableRow,
	Text,
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/shared/ui';

const VIEW_PIPELINE = 'View pipeline';

const LINK_CLASS_NAME =
	'font-medium text-primary-text underline-offset-4 hover:underline';

function CreatedAt({ iso }: { iso: string }): JSX.Element {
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

type JobRowProps = {
	job: Job;
};

export function JobRow({ job }: JobRowProps): JSX.Element {
	const jobLinkRef = useRef<HTMLAnchorElement>(null);

	const openJob = (event: MouseEvent<HTMLTableRowElement>): void => {
		// A link in the row navigates on its own, a modified click included.
		if (event.target instanceof Element && event.target.closest('a, button')) {
			return;
		}
		// Dragging to select text in a row ends in a click too.
		if (window.getSelection()?.isCollapsed === false) return;
		jobLinkRef.current?.click();
	};

	return (
		<TableRow className="cursor-pointer" onClick={openJob}>
			<TableCell>
				<Link
					ref={jobLinkRef}
					href={ROUTING_PATH.JOB_DETAILS(job.id)}
					className={LINK_CLASS_NAME}
				>
					<JobTypeLabel type={job.type} className="text-primary-text" />
				</Link>
			</TableCell>
			<TableCell>
				<JobStatusBadge job={job} className="max-w-xs" />
			</TableCell>
			<TableCell>
				<JobProgressBar job={job} className="max-w-xs min-w-40" />
			</TableCell>
			<TableCell>
				<AttemptsLabel job={job} />
			</TableCell>
			<TableCell>
				<CreatedAt iso={job.createdAt} />
			</TableCell>
			<TableCell>
				{job.pipelineId === null ? null : (
					<Text as="span">
						<Link
							href={ROUTING_PATH.PIPELINE_DETAILS(job.pipelineId)}
							className={LINK_CLASS_NAME}
						>
							{VIEW_PIPELINE}
							<span className="sr-only">
								{` for the ${jobTypeLabel(job.type)} job created ${formatRelativeTime(job.createdAt)}`}
							</span>
						</Link>
					</Text>
				)}
			</TableCell>
		</TableRow>
	);
}

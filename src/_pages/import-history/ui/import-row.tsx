'use client';

import type { JSX } from 'react';
import Link from 'next/link';

import { formatCount, type Job, JobStatusBadge } from '@/entities/job';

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

import { IMPORT_HISTORY_COPY } from '../config';
import { importCounts, importFileName } from '../lib';
import { ImportPipelineStatus } from './import-pipeline-status';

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

function Count({ value }: { value: number | undefined }): JSX.Element | null {
	return value === undefined ? null : (
		<Text as="span" className="tabular-nums">
			{formatCount(value)}
		</Text>
	);
}

type ImportRowProps = {
	job: Job;
};

export function ImportRow({ job }: ImportRowProps): JSX.Element {
	const fileName = importFileName(job);
	const counts = importCounts(job);
	const { pipelineId } = job;
	const rowName = (
		<span className="sr-only">
			{IMPORT_HISTORY_COPY.rowName(fileName, formatRelativeTime(job.createdAt))}
		</span>
	);

	return (
		<TableRow>
			<TableCell>
				{fileName === null ? null : (
					<Text as="span" className="font-mono">
						{fileName}
					</Text>
				)}
			</TableCell>
			<TableCell>
				<Text as="span">
					{pipelineId === null
						? IMPORT_HISTORY_COPY.importOnly
						: IMPORT_HISTORY_COPY.importAndEnrich}
				</Text>
			</TableCell>
			<TableCell>
				<CreatedAt iso={job.createdAt} />
			</TableCell>
			<TableCell>
				<Count value={counts?.imported} />
			</TableCell>
			<TableCell>
				<Count value={counts?.invalid} />
			</TableCell>
			<TableCell>
				{pipelineId === null ? (
					<JobStatusBadge job={job} className="max-w-xs" />
				) : (
					<ImportPipelineStatus pipelineId={pipelineId} />
				)}
			</TableCell>
			<TableCell>
				<Text as="span">
					{pipelineId === null ? (
						<Link
							href={ROUTING_PATH.JOB_DETAILS(job.id)}
							className={LINK_CLASS_NAME}
						>
							{IMPORT_HISTORY_COPY.viewJob}
							{rowName}
						</Link>
					) : (
						<Link
							href={ROUTING_PATH.PIPELINE_DETAILS(pipelineId)}
							className={LINK_CLASS_NAME}
						>
							{IMPORT_HISTORY_COPY.viewPipeline}
							{rowName}
						</Link>
					)}
				</Text>
			</TableCell>
		</TableRow>
	);
}

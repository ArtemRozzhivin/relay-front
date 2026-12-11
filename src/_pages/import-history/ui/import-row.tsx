'use client';

import type { JSX } from 'react';

import { type Job, JobStatusBadge } from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { formatCount, formatDateTime, formatRelativeTime } from '@/shared/lib';
import {
	TableCell,
	TableRow,
	Text,
	TextLink,
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/shared/ui';

import { IMPORT_HISTORY_COPY } from '../config';
import { importCounts, importFileName } from '../lib';
import { ImportPipelineStatus } from './import-pipeline-status';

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
						<TextLink href={ROUTING_PATH.JOB_DETAILS(job.id)} underline="hover">
							{IMPORT_HISTORY_COPY.viewJob}
							{rowName}
						</TextLink>
					) : (
						<TextLink
							href={ROUTING_PATH.PIPELINE_DETAILS(pipelineId)}
							underline="hover"
						>
							{IMPORT_HISTORY_COPY.viewPipeline}
							{rowName}
						</TextLink>
					)}
				</Text>
			</TableCell>
		</TableRow>
	);
}

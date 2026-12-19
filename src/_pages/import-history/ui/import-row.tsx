'use client';

import { type JSX, memo } from 'react';

import { type Job, JobStatusBadge } from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import {
	formatCount,
	formatRelativeTime,
	RELATIVE_TIME_REFRESH_MS,
} from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';
import { RelativeTime, TableCell, TableRow, Text, TextLink } from '@/shared/ui';

import { IMPORT_HISTORY_COPY } from '../config';
import { importCounts, importFileName } from '../lib';
import { ImportPipelineStatus } from './import-pipeline-status';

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

export const ImportRow = memo(function ImportRow({
	job,
}: ImportRowProps): JSX.Element {
	// The links' hidden row name says how long ago it started.
	useNow(RELATIVE_TIME_REFRESH_MS);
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
				<RelativeTime iso={job.createdAt} className="font-medium" />
			</TableCell>
			<TableCell>
				<Text as="span" variant="secondary">
					{pipelineId === null
						? IMPORT_HISTORY_COPY.importOnly
						: IMPORT_HISTORY_COPY.importAndEnrich}
				</Text>
			</TableCell>
			<TableCell>
				{pipelineId === null ? (
					<JobStatusBadge job={job} className="max-w-xs" />
				) : (
					<ImportPipelineStatus pipelineId={pipelineId} />
				)}
			</TableCell>
			<TableCell>
				<Count value={counts?.imported} />
			</TableCell>
			<TableCell>
				<Count value={counts?.invalid} />
			</TableCell>
			<TableCell>
				{fileName === null ? null : (
					<Text as="span" size="xs" variant="secondary" className="font-mono">
						{fileName}
					</Text>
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
});

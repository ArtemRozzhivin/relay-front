'use client';

import type { JSX } from 'react';

import { CancelJobButton } from '@/features/cancel-job';
import { DownloadErrorReportButton } from '@/features/download-error-report';
import { RetryJobButton } from '@/features/retry-job';

import type { Job } from '@/entities/job';

import { isPipelineImport } from '../lib';
import { useImportRetryWarning } from '../model';
import { ImportRetryWarning } from './import-retry-warning';

type JobActionsProps = {
	job: Job;
};

export function JobActions({ job }: JobActionsProps): JSX.Element {
	const { warning, isKnown } = useImportRetryWarning(job);

	return (
		<div className="flex flex-wrap items-center gap-2 empty:hidden">
			{/* Cancelling a pipeline's import before its fan-out fails the whole pipeline. */}
			{isPipelineImport(job) ? null : <CancelJobButton job={job} />}
			{isKnown ? (
				<RetryJobButton
					job={job}
					warning={
						warning === null ? undefined : <ImportRetryWarning kind={warning} />
					}
				/>
			) : null}
			<DownloadErrorReportButton job={job} />
		</div>
	);
}

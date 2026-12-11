'use client';

import type { JSX } from 'react';
import { Download } from 'lucide-react';

import { canDownloadErrorReport, type Job } from '@/entities/job';

import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, Text } from '@/shared/ui';

import { DOWNLOAD_ERROR_REPORT_COPY } from '../config';
import { useDownloadErrorReport } from '../model';

type DownloadErrorReportButtonProps = {
	job: Job;
	className?: string;
};

export function DownloadErrorReportButton({
	job,
	className,
}: DownloadErrorReportButtonProps): JSX.Element | null {
	const { download, isPreparing, isExpired, isBlocked } =
		useDownloadErrorReport(job.id);
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	if (!canDownloadErrorReport(job)) return null;

	// Mounted with the button, so each message is read out when it appears: screen readers don't
	// reliably re-read a focused button's new name.
	const status = (
		<Text
			role="status"
			variant="secondary"
			className={cn(!isExpired && 'sr-only', className)}
		>
			{isExpired
				? DOWNLOAD_ERROR_REPORT_COPY.expired
				: isPreparing
					? DOWNLOAD_ERROR_REPORT_COPY.pending
					: null}
		</Text>
	);

	if (isExpired) return status;

	// aria-disabled, not disabled: focus stays on it while the link is on its way or a 429 wait runs.
	return (
		<>
			{status}
			<Button
				ref={rescueFocus}
				type="button"
				variant="outline"
				color="secondary"
				aria-disabled={isPreparing || isBlocked}
				aria-busy={isPreparing}
				onClick={() => void download()}
				className={className}
			>
				<Download aria-hidden />
				{isPreparing
					? DOWNLOAD_ERROR_REPORT_COPY.pending
					: DOWNLOAD_ERROR_REPORT_COPY.action}
			</Button>
		</>
	);
}

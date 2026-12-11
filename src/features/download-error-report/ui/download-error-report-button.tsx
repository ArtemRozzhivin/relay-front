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

	// Mounted before the report expires, so the message is read out when it appears.
	const expiredStatus = (
		<Text
			role="status"
			variant="secondary"
			className={cn('empty:sr-only', className)}
		>
			{isExpired ? DOWNLOAD_ERROR_REPORT_COPY.expired : null}
		</Text>
	);

	if (isExpired) return expiredStatus;

	return (
		<>
			{expiredStatus}
			<Button
				ref={rescueFocus}
				type="button"
				variant="outline"
				color="secondary"
				disabled={isPreparing || isBlocked}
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

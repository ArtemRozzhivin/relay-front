'use client';

import type { JSX } from 'react';
import { SearchX } from 'lucide-react';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, EmptyState } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';

export function NoFailedJobs(): JSX.Element {
	return (
		<EmptyState
			title={FAILED_JOBS_COPY.noFailedJobs}
			description={FAILED_JOBS_COPY.noFailedJobsDescription}
		/>
	);
}

export function NoFailedJobsForReason(): JSX.Element {
	return (
		<EmptyState
			title={FAILED_JOBS_COPY.noFailedJobsForReason}
			description={FAILED_JOBS_COPY.noFailedJobsForReasonDescription}
		/>
	);
}

type NoMatchingFailedJobsProps = {
	disabled: boolean;
	onClearFilters: () => void;
};

export function NoMatchingFailedJobs({
	disabled,
	onClearFilters,
}: NoMatchingFailedJobsProps): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<EmptyState
			icon={SearchX}
			title={FAILED_JOBS_COPY.noMatchingFailedJobs}
			description={FAILED_JOBS_COPY.noMatchingFailedJobsDescription}
			action={
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					disabled={disabled}
					onClick={onClearFilters}
				>
					{FAILED_JOBS_COPY.clearFilters}
				</Button>
			}
		/>
	);
}

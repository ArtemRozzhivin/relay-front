'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, ClearFiltersButton, EmptyState } from '@/shared/ui';

import { JOBS_COPY } from '../config';

export function NoJobsYet(): JSX.Element {
	return (
		<EmptyState
			title={JOBS_COPY.noJobs}
			description={JOBS_COPY.noJobsDescription}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>{JOBS_COPY.startImport}</Link>
				</Button>
			}
		/>
	);
}

type NoMatchingJobsProps = {
	onClearFilters: () => void;
};

export function NoMatchingJobs({
	onClearFilters,
}: NoMatchingJobsProps): JSX.Element {
	return (
		<EmptyState
			icon={SearchX}
			title={JOBS_COPY.noMatchingJobs}
			description={JOBS_COPY.noMatchingJobsDescription}
			action={<ClearFiltersButton onClick={onClearFilters} />}
		/>
	);
}

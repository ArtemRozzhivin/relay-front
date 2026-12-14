'use client';

import type { JSX } from 'react';

import { JobsTable } from '@/widgets/jobs-table';

import { PageShell } from '@/shared/ui';

import { JOBS_COPY } from '../config';
import { useJobsFilters } from '../model';
import { NoJobsYet, NoMatchingJobs } from './jobs-empty-state';
import { JobsFilterBar } from './jobs-filter-bar';

export function JobsPage(): JSX.Element {
	const { filters, hasFilters, setStatus, setType, clearFilters } =
		useJobsFilters();

	return (
		<PageShell title={JOBS_COPY.title} className="gap-6">
			<JobsFilterBar
				status={filters.status}
				type={filters.type}
				onStatusChange={setStatus}
				onTypeChange={setType}
			/>
			<JobsTable
				filters={filters}
				emptyState={
					hasFilters ? (
						<NoMatchingJobs onClearFilters={clearFilters} />
					) : (
						<NoJobsYet />
					)
				}
			/>
		</PageShell>
	);
}

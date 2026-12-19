'use client';

import { type JSX, useState } from 'react';

import { DEAD_LETTER_ERROR_CODES } from '@/entities/job';

import { PageShell, Panel, Tabs, TabsContent } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';
import {
	useDateRangeDraft,
	useFailedJobsFilters,
	useReasonCounts,
} from '../model';
import { CountsError, CountsStatus } from './counts-status';
import {
	NoFailedJobs,
	NoFailedJobsForReason,
	NoMatchingFailedJobs,
} from './failed-jobs-empty-state';
import { FailedJobsFilterBar } from './failed-jobs-filter-bar';
import { ReasonPanel } from './reason-panel';
import { ReasonTabList } from './reason-tab-list';

export function FailedJobsPage(): JSX.Element {
	const filters = useFailedJobsFilters();
	const range = useDateRangeDraft(filters.range, filters.setRange);
	const counts = useReasonCounts();
	const [isRedriving, setIsRedriving] = useState(false);
	const hasDateError = range.isInverted || range.isIncomplete;
	const reason = filters.filter.errorCode;

	const clearFilters = (): void => {
		filters.clearFilters();
		range.reset();
	};

	const hasNoFailedJobs = DEAD_LETTER_ERROR_CODES.every(
		(code) => counts.counts[code].count === 0,
	);
	const emptyState = filters.hasFilters ? (
		<NoMatchingFailedJobs
			disabled={isRedriving}
			onClearFilters={clearFilters}
		/>
	) : hasNoFailedJobs ? (
		<NoFailedJobs />
	) : (
		<NoFailedJobsForReason />
	);

	return (
		<PageShell
			title={FAILED_JOBS_COPY.title}
			description={FAILED_JOBS_COPY.description}
		>
			<Tabs
				value={reason}
				onValueChange={(value) => {
					const picked = DEAD_LETTER_ERROR_CODES.find((code) => code === value);
					if (picked) filters.setReason(picked);
				}}
				className="gap-0"
			>
				<Panel>
					<div className="flex flex-wrap items-end justify-between gap-x-6 border-b border-border px-4">
						<ReasonTabList counts={counts.counts} disabled={isRedriving} />
						<CountsStatus
							isRefreshing={counts.isRefreshing}
							waitSeconds={counts.waitSeconds}
							disabled={isRedriving}
							onRefresh={counts.refreshAll}
							className="py-2"
						/>
					</div>
					{counts.error ? (
						<CountsError
							error={counts.error}
							className="border-b border-border px-4 py-2"
						/>
					) : null}
					{/* One panel for whichever tab is picked, so the filters in it keep what is typed. */}
					<TabsContent value={reason} className="flex flex-col">
						<ReasonPanel
							filter={filters.filter}
							toolbar={(retryAll) => (
								<FailedJobsFilterBar
									type={filters.filter.type}
									dates={range.inputs}
									datesKey={range.inputsKey}
									isRangeInverted={range.isInverted}
									canClear={filters.hasFilters || hasDateError}
									disabled={isRedriving}
									onTypeChange={filters.setType}
									onDateChange={range.change}
									onDateLeave={range.leave}
									onClearFilters={clearFilters}
									action={retryAll}
								/>
							)}
							emptyState={emptyState}
							canRetryAll={!hasDateError}
							onRedriveFinished={(outcome) => counts.refresh(outcome.errorCode)}
							onRedriveRunningChange={setIsRedriving}
						/>
					</TabsContent>
				</Panel>
			</Tabs>
		</PageShell>
	);
}

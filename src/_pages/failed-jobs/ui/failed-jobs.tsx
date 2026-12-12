'use client';

import { type JSX, useState } from 'react';

import { DEAD_LETTER_ERROR_CODES } from '@/entities/job';

import { Container, H1, Tabs, TabsContent } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';
import {
	useDateRangeDraft,
	useFailedJobsFilters,
	useReasonCounts,
} from '../model';
import { CountsStatus } from './counts-status';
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
		<main className="py-16">
			<Container className="flex flex-col gap-6">
				<H1>{FAILED_JOBS_COPY.title}</H1>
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
				/>
				<Tabs
					value={filters.filter.errorCode}
					onValueChange={(value) => {
						const picked = DEAD_LETTER_ERROR_CODES.find(
							(code) => code === value,
						);
						if (picked) filters.setReason(picked);
					}}
					className="gap-4"
				>
					<div className="flex flex-wrap items-start justify-between gap-4">
						<ReasonTabList counts={counts.counts} disabled={isRedriving} />
						<CountsStatus
							error={counts.error}
							isRefreshing={counts.isRefreshing}
							waitSeconds={counts.waitSeconds}
							disabled={isRedriving}
							onRefresh={counts.refreshAll}
						/>
					</div>
					{DEAD_LETTER_ERROR_CODES.map((code) => (
						<TabsContent key={code} value={code}>
							<ReasonPanel
								filter={{ ...filters.filter, errorCode: code }}
								emptyState={emptyState}
								canRetryAll={!hasDateError}
								onRedriveFinished={(outcome) =>
									counts.refresh(outcome.errorCode)
								}
								onRedriveRunningChange={setIsRedriving}
							/>
						</TabsContent>
					))}
				</Tabs>
			</Container>
		</main>
	);
}

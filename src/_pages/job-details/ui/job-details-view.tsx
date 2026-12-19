import type { JSX } from 'react';

import {
	isJobFinal,
	isKnownJobType,
	type Job,
	JobErrorMessage,
	JobPayloadView,
	JobProgressBar,
	JobResultSummary,
	JobStatusAnnouncer,
	JobStatusBadge,
	jobStatusView,
	jobTypeLabel,
	progressView,
	resultSummary,
} from '@/entities/job';

import { cn } from '@/shared/lib';
import { PageHeader, SectionCard } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';
import { JobActions } from './job-actions';
import { JobFacts } from './job-facts';

const SECTION_IDS = {
	error: 'job-error',
	progress: 'job-progress',
	details: 'job-details',
	result: 'job-result',
	input: 'job-input',
} as const;

type JobDetailsViewProps = {
	job: Job;
};

export function JobDetailsView({ job }: JobDetailsViewProps): JSX.Element {
	const hasFailed = job.status === 'DEAD_LETTERED' && job.error !== null;
	const status = jobStatusView(job);
	const isRetrying = status.state === 'retrying' && status.detail !== null;
	// A finished job's progress is one line in Details, not a card of its own.
	const hasProgress =
		isRetrying ||
		(!isJobFinal(job.status) && progressView(job).kind !== 'none');
	const hasResult = resultSummary(job) !== null;
	const hasInput = isKnownJobType(job.type);
	const hasMain = hasFailed || hasProgress || hasResult || hasInput;

	return (
		<>
			{/* Only the title row: progress arriving lower down can't move the actions in it. */}
			<header>
				<PageHeader
					title={jobTypeLabel(job.type)}
					status={
						<>
							<JobStatusBadge job={job} showDetail={false} />
							<JobStatusAnnouncer key={job.id} job={job} />
						</>
					}
					action={<JobActions job={job} />}
				/>
			</header>
			<div className="flex flex-col gap-6 lg:flex-row lg:items-start">
				{hasMain ? (
					<div className="flex min-w-0 flex-1 flex-col gap-6">
						{hasFailed ? (
							<SectionCard
								headingId={SECTION_IDS.error}
								title={JOB_DETAILS_COPY.whatWentWrong}
							>
								<JobErrorMessage job={job} />
							</SectionCard>
						) : null}
						{hasProgress ? (
							<SectionCard
								headingId={SECTION_IDS.progress}
								title={JOB_DETAILS_COPY.progress}
							>
								<JobProgressBar job={job} />
								{isRetrying ? <JobErrorMessage job={job} /> : null}
							</SectionCard>
						) : null}
						{hasResult ? (
							<SectionCard
								headingId={SECTION_IDS.result}
								title={JOB_DETAILS_COPY.result}
							>
								<JobResultSummary job={job} factsAs="figures" />
							</SectionCard>
						) : null}
						{hasInput ? (
							<SectionCard
								headingId={SECTION_IDS.input}
								title={JOB_DETAILS_COPY.input}
							>
								<JobPayloadView job={job} />
							</SectionCard>
						) : null}
					</div>
				) : null}
				<SectionCard
					headingId={SECTION_IDS.details}
					title={JOB_DETAILS_COPY.details}
					className={cn('min-w-0', hasMain ? 'lg:w-96 lg:shrink-0' : 'flex-1')}
				>
					<JobFacts job={job} />
				</SectionCard>
			</div>
		</>
	);
}

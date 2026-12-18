import type { JSX, ReactNode } from 'react';

import {
	isKnownJobType,
	type Job,
	JobErrorMessage,
	JobPayloadView,
	JobProgressBar,
	JobResultSummary,
	JobStatusAnnouncer,
	JobStatusBadge,
	jobTypeLabel,
	resultSummary,
} from '@/entities/job';

import { PageHeader, SectionCard } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';
import { JobActions } from './job-actions';
import { JobFacts } from './job-facts';

const SECTION_IDS = {
	details: 'job-details',
	result: 'job-result',
	input: 'job-input',
} as const;

type SectionProps = {
	id: string;
	title: string;
	children: ReactNode;
};

function Section({ id, title, children }: SectionProps): JSX.Element {
	return (
		<SectionCard headingId={id} title={title}>
			{children}
		</SectionCard>
	);
}

type JobDetailsViewProps = {
	job: Job;
};

export function JobDetailsView({ job }: JobDetailsViewProps): JSX.Element {
	return (
		<>
			<header className="flex flex-col gap-3">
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
				<JobProgressBar job={job} className="max-w-md" />
				<JobErrorMessage job={job} className="max-w-prose" />
			</header>
			<Section id={SECTION_IDS.details} title={JOB_DETAILS_COPY.details}>
				<JobFacts job={job} />
			</Section>
			{resultSummary(job) === null ? null : (
				<Section id={SECTION_IDS.result} title={JOB_DETAILS_COPY.result}>
					<JobResultSummary job={job} />
				</Section>
			)}
			{isKnownJobType(job.type) ? (
				<Section id={SECTION_IDS.input} title={JOB_DETAILS_COPY.input}>
					<JobPayloadView job={job} />
				</Section>
			) : null}
		</>
	);
}

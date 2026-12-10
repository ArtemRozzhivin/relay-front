import type { JSX, ReactNode } from 'react';

import {
	type Job,
	JobErrorMessage,
	JobPayloadView,
	JobProgressBar,
	JobResultSummary,
	JobStatusAnnouncer,
	JobStatusBadge,
	resultSummary,
} from '@/entities/job';

import { H1, H2 } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';
import { isKnownJobType, jobTitle } from '../lib';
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
		<section aria-labelledby={id} className="flex flex-col gap-3">
			<H2 id={id} className="text-xl">
				{title}
			</H2>
			{children}
		</section>
	);
}

type JobDetailsViewProps = {
	job: Job;
};

export function JobDetailsView({ job }: JobDetailsViewProps): JSX.Element {
	return (
		<>
			<header className="flex flex-col gap-4">
				<div className="flex flex-wrap items-center gap-3">
					<H1>{jobTitle(job.type)}</H1>
					<JobStatusBadge job={job} showDetail={false} />
					<JobStatusAnnouncer key={job.id} job={job} />
				</div>
				<JobProgressBar job={job} className="max-w-md" />
				<JobErrorMessage job={job} className="max-w-prose" />
				<JobActions job={job} />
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

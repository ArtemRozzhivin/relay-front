'use client';

import type { JSX } from 'react';

import { useJob } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { API_ERROR_CODES, resolveErrorCopy } from '@/shared/config';
import { isUuid } from '@/shared/lib';
import { ErrorState, PageShell } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';
import { JobDetailsSkeleton } from './job-details-skeleton';
import { JobDetailsView } from './job-details-view';

const NOT_FOUND_MESSAGE = resolveErrorCopy(API_ERROR_CODES.JOB_NOT_FOUND);

type JobDetailsPageProps = {
	id: string;
};

function JobDetailsContent({ id }: JobDetailsPageProps): JSX.Element {
	// The API answers a non-UUID id with 400, so it is never asked.
	const validId = isUuid(id);
	// An action's answer can cache the job without its times: it reads them only for a view on screen.
	const { job, isLoading, error, refetch } = useJob(validId ? id : null, {
		refetchOnMountOrArgChange: true,
	});

	// A 404 keeps the job from the last answer in the cache, so the error decides first.
	if (!validId || error?.code === API_ERROR_CODES.JOB_NOT_FOUND) {
		return (
			<ErrorState
				variant="not-found"
				titleAs="h1"
				title={JOB_DETAILS_COPY.notFoundTitle}
				message={NOT_FOUND_MESSAGE}
			/>
		);
	}

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;

	if (job === undefined) {
		return isLoading || errorState === null ? (
			<JobDetailsSkeleton />
		) : (
			errorState
		);
	}

	return (
		<>
			{errorState}
			<JobDetailsView job={job} />
		</>
	);
}

export function JobDetailsPage({ id }: JobDetailsPageProps): JSX.Element {
	return (
		<PageShell>
			<JobDetailsContent id={id} />
		</PageShell>
	);
}

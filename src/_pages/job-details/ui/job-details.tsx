'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { useJob } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import {
	API_ERROR_CODES,
	resolveErrorCopy,
	ROUTING_PATH,
} from '@/shared/config';
import { isUuid } from '@/shared/lib';
import { Container, ErrorState, Text } from '@/shared/ui';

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
	const { job, isLoading, error, refetch } = useJob(validId ? id : null);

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
		<main className="py-16">
			<Container className="flex flex-col gap-8">
				<Link
					href={ROUTING_PATH.JOBS}
					className="inline-flex items-center gap-1 self-start text-primary-text underline-offset-4 hover:underline"
				>
					<ArrowLeft aria-hidden="true" className="size-4" />
					<Text as="span" className="font-medium text-primary-text">
						{JOB_DETAILS_COPY.allJobs}
					</Text>
				</Link>
				<JobDetailsContent id={id} />
			</Container>
		</main>
	);
}

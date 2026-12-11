import type { JSX } from 'react';

import { Container, Skeleton } from '@/shared/ui';

import { JobDetailsSkeleton } from './job-details-skeleton';

export function JobDetailsLoading(): JSX.Element {
	return (
		<main className="py-16">
			<Container className="flex flex-col gap-8">
				{/* Where the page's "All jobs" link lands, so nothing moves when it does. */}
				<Skeleton aria-hidden="true" className="h-5 w-20" />
				<JobDetailsSkeleton />
			</Container>
		</main>
	);
}

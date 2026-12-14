import type { JSX } from 'react';

import { PageShell, Skeleton } from '@/shared/ui';

import { JobDetailsSkeleton } from './job-details-skeleton';

export function JobDetailsLoading(): JSX.Element {
	return (
		<PageShell>
			{/* Where the page's "All jobs" link lands, so nothing moves when it does. */}
			<Skeleton aria-hidden="true" className="h-5 w-20" />
			<JobDetailsSkeleton />
		</PageShell>
	);
}

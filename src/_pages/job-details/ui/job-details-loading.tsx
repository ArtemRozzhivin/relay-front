import type { JSX } from 'react';

import { PageShell } from '@/shared/ui';

import { JobDetailsSkeleton } from './job-details-skeleton';

export function JobDetailsLoading(): JSX.Element {
	return (
		<PageShell>
			<JobDetailsSkeleton />
		</PageShell>
	);
}

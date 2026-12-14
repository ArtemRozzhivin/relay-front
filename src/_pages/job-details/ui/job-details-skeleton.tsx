import type { JSX } from 'react';

import { FactListSkeleton, LoadingAnnouncer, Skeleton } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';

const SKELETON_FACTS = 8;

export function JobDetailsSkeleton(): JSX.Element {
	return (
		<div>
			<LoadingAnnouncer label={JOB_DETAILS_COPY.loading} />
			<div aria-hidden="true" className="flex flex-col gap-6">
				<Skeleton className="h-10 w-48" />
				<Skeleton className="h-2 w-full max-w-md" />
				<FactListSkeleton count={SKELETON_FACTS} />
			</div>
		</div>
	);
}

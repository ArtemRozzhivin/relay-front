import type { JSX } from 'react';

import { FactListSkeleton, LoadingAnnouncer, Skeleton } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';

const SKELETON_FACTS = 4;

export function PipelineSkeleton(): JSX.Element {
	return (
		<div>
			<LoadingAnnouncer label={COPY.loading} />
			<div aria-hidden="true" className="flex flex-col gap-6">
				<Skeleton className="h-10 w-48" />
				<FactListSkeleton count={SKELETON_FACTS} />
				<Skeleton className="h-40 w-full" />
				<div className="grid gap-4 md:grid-cols-2">
					<Skeleton className="h-32" />
					<Skeleton className="h-32" />
				</div>
				<Skeleton className="h-20 w-full" />
			</div>
		</div>
	);
}

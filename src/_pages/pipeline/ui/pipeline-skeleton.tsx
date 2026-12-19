import type { JSX } from 'react';

import { FactListSkeleton, LoadingAnnouncer, Skeleton } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';

const SKELETON_FACTS = 4;

export function PipelineSkeleton(): JSX.Element {
	return (
		<div>
			<LoadingAnnouncer label={COPY.loading} />
			<div aria-hidden="true" className="flex flex-col gap-4">
				<Skeleton className="h-8 w-48" />
				<div className="flex flex-col gap-4 rounded-lg border border-border p-4">
					<Skeleton className="h-24 w-full" />
					<FactListSkeleton count={SKELETON_FACTS} />
				</div>
				<Skeleton className="mt-2 h-56 w-full rounded-lg" />
			</div>
		</div>
	);
}

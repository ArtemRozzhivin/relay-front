import type { JSX } from 'react';

import { FactListSkeleton, Skeleton, Text } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';

const SKELETON_FACTS = 8;

export function JobDetailsSkeleton(): JSX.Element {
	return (
		<div aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{JOB_DETAILS_COPY.loading}
			</Text>
			<div aria-hidden="true" className="flex flex-col gap-6">
				<Skeleton className="h-10 w-48" />
				<Skeleton className="h-2 w-full max-w-md" />
				<FactListSkeleton count={SKELETON_FACTS} />
			</div>
		</div>
	);
}

import type { JSX } from 'react';

import { Skeleton, Text } from '@/shared/ui';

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
				<div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
					{Array.from({ length: SKELETON_FACTS }, (_, index) => (
						<Skeleton key={index} className="h-10" />
					))}
				</div>
			</div>
		</div>
	);
}

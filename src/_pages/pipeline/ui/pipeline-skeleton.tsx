import type { JSX } from 'react';

import { Skeleton, Text } from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';

const SKELETON_FACTS = 4;

export function PipelineSkeleton(): JSX.Element {
	return (
		<div aria-busy="true">
			<Text as="span" role="status" className="sr-only">
				{COPY.loading}
			</Text>
			<div aria-hidden="true" className="flex flex-col gap-6">
				<Skeleton className="h-10 w-48" />
				<div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
					{Array.from({ length: SKELETON_FACTS }, (_, index) => (
						<Skeleton key={index} className="h-10" />
					))}
				</div>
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

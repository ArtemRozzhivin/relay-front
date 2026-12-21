import type { JSX } from 'react';

import { RelayTrackSkeleton } from '@/widgets/pipeline-stages';

import {
	FactListSkeleton,
	LoadingAnnouncer,
	Panel,
	Skeleton,
} from '@/shared/ui';

import { PIPELINE_PAGE_COPY as COPY } from '../config';

const SKELETON_FACTS = 4;

export function PipelineSkeleton(): JSX.Element {
	return (
		<div>
			<LoadingAnnouncer label={COPY.loading} />
			<div aria-hidden="true" className="flex flex-col gap-4">
				<Skeleton className="h-8 w-48" />
				<Panel>
					<RelayTrackSkeleton className="p-4" />
					<FactListSkeleton
						count={SKELETON_FACTS}
						className="border-t border-border px-4 py-3"
					/>
				</Panel>
				<Skeleton className="mt-2 h-56 w-full rounded-lg" />
			</div>
		</div>
	);
}

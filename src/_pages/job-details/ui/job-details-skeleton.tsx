import type { JSX } from 'react';

import { LoadingAnnouncer, Panel, PanelBody, Skeleton } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';
import { DETAILS_COLUMN_CLASS_NAME } from './job-details-view';

const SKELETON_FACTS = 6;

export function JobDetailsSkeleton(): JSX.Element {
	return (
		<div>
			<LoadingAnnouncer label={JOB_DETAILS_COPY.loading} />
			<div aria-hidden="true" className="flex flex-col gap-6">
				<Skeleton className="h-8 w-56" />
				<div className="flex flex-col gap-6 lg:flex-row lg:items-start">
					<Skeleton className="h-44 min-w-0 flex-1 rounded-lg" />
					<Panel className={DETAILS_COLUMN_CLASS_NAME}>
						<PanelBody className="gap-3">
							{Array.from({ length: SKELETON_FACTS }, (_, index) => (
								<Skeleton key={index} className="h-5" />
							))}
						</PanelBody>
					</Panel>
				</div>
			</div>
		</div>
	);
}

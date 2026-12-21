import type { JSX } from 'react';

import { JobsTable } from '@/widgets/jobs-table';

import { ROUTING_PATH } from '@/shared/config';
import { EmptyState, SectionCard } from '@/shared/ui';

import { OVERVIEW_COPY as COPY, RECENT_ACTIVITY_LIMIT } from '../config';
import { SectionLink } from './section-link';

const HEADING_ID = 'overview-recent-activity';

export function RecentActivity(): JSX.Element {
	return (
		<SectionCard
			headingId={HEADING_ID}
			title={COPY.recentActivity}
			action={
				<SectionLink href={ROUTING_PATH.JOBS}>{COPY.viewAllJobs}</SectionLink>
			}
			contentClassName="p-0"
		>
			<JobsTable
				limit={RECENT_ACTIVITY_LIMIT}
				showLoadMore={false}
				emptyState={
					<EmptyState
						title={COPY.noActivity}
						description={COPY.noActivityDescription}
						className="py-6"
					/>
				}
			/>
		</SectionCard>
	);
}

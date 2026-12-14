import type { JSX } from 'react';

import { PageShell } from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { CurrentPipelineCard } from './current-pipeline-card';
import { FailedJobsCard } from './failed-jobs-card';
import { QuickActions } from './quick-actions';
import { RecentActivity } from './recent-activity';

export function OverviewPage(): JSX.Element {
	return (
		<PageShell title={COPY.title}>
			<div className="grid gap-6 lg:grid-cols-3">
				<CurrentPipelineCard className="lg:col-span-2" />
				<div className="flex flex-col gap-6">
					<FailedJobsCard />
					<QuickActions />
				</div>
			</div>
			<RecentActivity />
		</PageShell>
	);
}

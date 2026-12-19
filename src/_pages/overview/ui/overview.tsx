import type { JSX } from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, PageShell } from '@/shared/ui';

import { OVERVIEW_COPY as COPY } from '../config';
import { CurrentPipeline } from './current-pipeline';
import { FailedJobsCallout } from './failed-jobs-callout';
import { RecentActivity } from './recent-activity';
import { StatStrip } from './stat-strip';

export function OverviewPage(): JSX.Element {
	return (
		<PageShell
			title={COPY.title}
			description={COPY.description}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						<Upload aria-hidden="true" />
						{COPY.newImport}
					</Link>
				</Button>
			}
		>
			<div className="flex flex-col gap-3">
				<FailedJobsCallout />
				<StatStrip />
			</div>
			<CurrentPipeline />
			<RecentActivity />
		</PageShell>
	);
}

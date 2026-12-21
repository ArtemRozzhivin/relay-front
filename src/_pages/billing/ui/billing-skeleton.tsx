import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { LoadingAnnouncer, Panel, PanelToolbar, Skeleton } from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';
import { PLAN_HEADER_CLASS_NAME } from './plan-card';
import { UsageStripSkeleton } from './usage-strip';

export function BillingSkeleton(): JSX.Element {
	return (
		<>
			<LoadingAnnouncer label={COPY.loading} />
			<Panel aria-hidden="true">
				<PanelToolbar className={cn(PLAN_HEADER_CLASS_NAME, 'justify-between')}>
					<Skeleton className="h-5 w-28" />
					<Skeleton className="h-9 w-56" />
				</PanelToolbar>
				<UsageStripSkeleton />
			</Panel>
		</>
	);
}

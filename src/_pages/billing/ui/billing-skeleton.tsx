import type { JSX } from 'react';

import { LoadingAnnouncer, Skeleton } from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';

const METERS = 3;

export function BillingSkeleton(): JSX.Element {
	return (
		<>
			<LoadingAnnouncer label={COPY.loading} />
			<div
				aria-hidden="true"
				className="flex flex-col overflow-hidden rounded-lg border border-border bg-card"
			>
				<div className="flex min-h-15 items-center justify-between gap-4 border-b border-border px-4 py-3">
					<Skeleton className="h-5 w-28" />
					<Skeleton className="h-9 w-56" />
				</div>
				<div className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
					{Array.from({ length: METERS }, (_, index) => (
						<div key={index} className="flex flex-col gap-3 px-4 py-4">
							<Skeleton className="h-4 w-36" />
							<Skeleton className="h-6 w-24" />
							<Skeleton className="h-1.5 w-full" />
						</div>
					))}
				</div>
			</div>
		</>
	);
}

import type { JSX } from 'react';

import { LoadingAnnouncer, Skeleton } from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';

export function BillingSkeleton(): JSX.Element {
	return (
		<>
			<LoadingAnnouncer label={COPY.loading} />
			<Skeleton aria-hidden="true" className="h-40 w-full rounded-xl" />
			<Skeleton aria-hidden="true" className="h-72 w-full rounded-xl" />
		</>
	);
}

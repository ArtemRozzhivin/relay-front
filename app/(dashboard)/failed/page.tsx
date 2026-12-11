import { type JSX, Suspense } from 'react';
import type { Metadata } from 'next';

import { FailedJobsPage } from '@/_pages/failed-jobs';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.FAILED_JOBS };

// The page reads the URL; without SessionGate above it, the build would prerender that read.
export default function Page(): JSX.Element {
	return (
		<Suspense>
			<FailedJobsPage />
		</Suspense>
	);
}

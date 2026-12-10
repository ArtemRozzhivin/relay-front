import { type JSX, Suspense } from 'react';
import type { Metadata } from 'next';

import { FailedJobsPage } from '@/_pages/failed-jobs';

export const metadata: Metadata = { title: 'Failed jobs' };

// The page reads the URL; without SessionGate above it, the build would prerender that read.
export default function Page(): JSX.Element {
	return (
		<Suspense>
			<FailedJobsPage />
		</Suspense>
	);
}

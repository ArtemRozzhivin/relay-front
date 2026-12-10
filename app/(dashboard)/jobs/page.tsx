import { type JSX, Suspense } from 'react';
import type { Metadata } from 'next';

import { JobsPage } from '@/_pages/jobs';

export const metadata: Metadata = { title: 'Jobs' };

// The page reads the URL; without SessionGate above it, the build would prerender that read.
export default function Page(): JSX.Element {
	return (
		<Suspense>
			<JobsPage />
		</Suspense>
	);
}

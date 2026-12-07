import { type JSX, Suspense } from 'react';

import { JobsPage } from '@/_pages/jobs';

// The page reads the URL; without SessionGate above it, the build would prerender that read.
export default function Page(): JSX.Element {
	return (
		<Suspense>
			<JobsPage />
		</Suspense>
	);
}

import { type JSX, Suspense } from 'react';
import type { Metadata } from 'next';

import { AdminApiKeysPage } from '@/_pages/admin-api-keys';

export const metadata: Metadata = { title: 'Admin · API keys' };

// The page reads the URL; without SessionGate above it, the build would prerender that read.
export default function Page(): JSX.Element {
	return (
		<Suspense>
			<AdminApiKeysPage />
		</Suspense>
	);
}

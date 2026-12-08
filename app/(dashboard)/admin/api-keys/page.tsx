import { type JSX, Suspense } from 'react';

import { AdminApiKeysPage } from '@/_pages/admin-api-keys';

// The page reads the URL; without SessionGate above it, the build would prerender that read.
export default function Page(): JSX.Element {
	return (
		<Suspense>
			<AdminApiKeysPage />
		</Suspense>
	);
}

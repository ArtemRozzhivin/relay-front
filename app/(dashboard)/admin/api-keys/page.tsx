import { type JSX, Suspense } from 'react';
import type { Metadata } from 'next';

import { AdminApiKeysPage } from '@/_pages/admin-api-keys';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.ADMIN.API_KEYS };

// The page reads the URL; without SessionGate above it, the build would prerender that read.
export default function Page(): JSX.Element {
	return (
		<Suspense>
			<AdminApiKeysPage />
		</Suspense>
	);
}

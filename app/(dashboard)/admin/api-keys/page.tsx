import type { JSX } from 'react';
import type { Metadata } from 'next';

import { AdminApiKeysPage } from '@/_pages/admin-api-keys';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.ADMIN.API_KEYS };

export default function Page(): JSX.Element {
	return <AdminApiKeysPage />;
}

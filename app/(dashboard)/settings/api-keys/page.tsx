import type { JSX } from 'react';
import type { Metadata } from 'next';

import { ApiKeysPage } from '@/_pages/api-keys';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.SETTINGS.API_KEYS };

export default function Page(): JSX.Element {
	return <ApiKeysPage />;
}

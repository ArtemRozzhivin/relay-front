import type { JSX } from 'react';
import type { Metadata } from 'next';

import { ImportHistoryPage } from '@/_pages/import-history';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.IMPORTS.ROOT };

export default function Page(): JSX.Element {
	return <ImportHistoryPage />;
}

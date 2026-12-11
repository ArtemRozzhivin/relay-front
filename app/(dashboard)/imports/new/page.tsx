import type { JSX } from 'react';
import type { Metadata } from 'next';

import { NewImportPage } from '@/_pages/new-import';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.IMPORTS.NEW };

export default function Page(): JSX.Element {
	return <NewImportPage />;
}

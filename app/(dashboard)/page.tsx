import type { JSX } from 'react';
import type { Metadata } from 'next';

import { OverviewPage } from '@/_pages/overview';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.HOME };

export default function Page(): JSX.Element {
	return <OverviewPage />;
}

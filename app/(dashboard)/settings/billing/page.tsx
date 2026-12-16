import type { JSX } from 'react';
import type { Metadata } from 'next';

import { BillingPage } from '@/_pages/billing';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.SETTINGS.BILLING };

export default function Page(): JSX.Element {
	return <BillingPage />;
}

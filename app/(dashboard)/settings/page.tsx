import type { JSX } from 'react';
import type { Metadata } from 'next';

import { AccountPage } from '@/_pages/account';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.SETTINGS.ROOT };

export default function Page(): JSX.Element {
	return <AccountPage />;
}

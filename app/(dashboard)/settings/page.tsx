import type { JSX } from 'react';
import type { Metadata } from 'next';

import { AccountPage } from '@/_pages/account';

export const metadata: Metadata = { title: 'Account' };

export default function Page(): JSX.Element {
	return <AccountPage />;
}

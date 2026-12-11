import type { JSX } from 'react';
import type { Metadata } from 'next';

import { LoginPage } from '@/_pages/login';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.LOGIN };

export default function Page(): JSX.Element {
	return <LoginPage />;
}

import type { JSX } from 'react';
import type { Metadata } from 'next';

import { RegisterPage } from '@/_pages/register';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.REGISTER };

export default function Page(): JSX.Element {
	return <RegisterPage />;
}

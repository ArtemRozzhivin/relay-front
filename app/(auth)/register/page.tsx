import type { JSX } from 'react';
import type { Metadata } from 'next';

import { RegisterPage } from '@/_pages/register';

import { PAGE_DESCRIPTIONS, PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

export const metadata: Metadata = {
	title: PAGE_TITLES.REGISTER,
	description: PAGE_DESCRIPTIONS.REGISTER,
	alternates: { canonical: ROUTING_PATH.REGISTER },
};

export default function Page(): JSX.Element {
	return <RegisterPage />;
}

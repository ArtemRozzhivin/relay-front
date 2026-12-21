import type { JSX } from 'react';
import type { Metadata } from 'next';

import { LoginPage } from '@/_pages/login';

import { PAGE_DESCRIPTIONS, PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

// The proxy sends signed-out visitors here with ?next=…: every variant is this one page.
export const metadata: Metadata = {
	title: PAGE_TITLES.LOGIN,
	description: PAGE_DESCRIPTIONS.LOGIN,
	alternates: { canonical: ROUTING_PATH.LOGIN },
};

export default function Page(): JSX.Element {
	return <LoginPage />;
}

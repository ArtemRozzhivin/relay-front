import type { JSX } from 'react';
import type { Metadata } from 'next';

import { NotFoundPage } from '@/_pages/not-found';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.NOT_FOUND };

export default function NotFound(): JSX.Element {
	return <NotFoundPage />;
}

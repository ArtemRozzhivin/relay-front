import type { JSX } from 'react';
import type { Metadata } from 'next';

import { NotFoundContent } from '@/_pages/not-found';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.NOT_FOUND };

// Without it, a dashboard page's notFound() renders the root not-found, and its own shell, inside this layout's.
export default function NotFound(): JSX.Element {
	return <NotFoundContent />;
}

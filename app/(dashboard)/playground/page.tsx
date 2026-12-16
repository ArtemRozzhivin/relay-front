import type { JSX } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { PlaygroundPage } from '@/_pages/playground';

import { PAGE_TITLES, TEST_JOB_TYPES_ENABLED } from '@/shared/config';

// A page's notFound() keeps the page's own title, so switched off it takes the 404's.
export const metadata: Metadata = {
	title: TEST_JOB_TYPES_ENABLED
		? PAGE_TITLES.PLAYGROUND
		: PAGE_TITLES.NOT_FOUND,
};

export default function Page(): JSX.Element {
	if (!TEST_JOB_TYPES_ENABLED) {
		notFound();
	}

	return <PlaygroundPage />;
}

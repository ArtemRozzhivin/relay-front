import type { JSX } from 'react';
import type { Metadata } from 'next';

import { JobsPage } from '@/_pages/jobs';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.JOBS };

export default function Page(): JSX.Element {
	return <JobsPage />;
}

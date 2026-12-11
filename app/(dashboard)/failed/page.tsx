import type { JSX } from 'react';
import type { Metadata } from 'next';

import { FailedJobsPage } from '@/_pages/failed-jobs';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.FAILED_JOBS };

export default function Page(): JSX.Element {
	return <FailedJobsPage />;
}

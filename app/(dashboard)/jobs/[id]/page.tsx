import type { JSX } from 'react';
import type { Metadata } from 'next';

import { JobDetailsPage } from '@/_pages/job-details';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.JOB_DETAILS };

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;

	return <JobDetailsPage id={id} />;
}

import type { JSX } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { JobDetailsPage } from '@/_pages/job-details';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.JOB_DETAILS };

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;
	// Relay matches an id in any case but answers and sends events in lower case, the cache's key.
	const canonical = id.toLowerCase();
	if (id !== canonical) redirect(ROUTING_PATH.JOB_DETAILS(canonical));

	return <JobDetailsPage id={id} />;
}

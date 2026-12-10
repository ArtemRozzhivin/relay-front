import type { JSX } from 'react';
import type { Metadata } from 'next';

import { JobDetailsPage } from '@/_pages/job-details';

export const metadata: Metadata = { title: 'Job details' };

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;

	return <JobDetailsPage id={id} />;
}

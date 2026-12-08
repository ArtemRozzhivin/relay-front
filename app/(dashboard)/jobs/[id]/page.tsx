import type { JSX } from 'react';

import { JobDetailsPage } from '@/_pages/job-details';

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;

	return <JobDetailsPage id={id} />;
}

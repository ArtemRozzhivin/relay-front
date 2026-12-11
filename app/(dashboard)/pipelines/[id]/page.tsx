import type { JSX } from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { PipelinePage } from '@/_pages/pipeline';

import { PAGE_TITLES, ROUTING_PATH } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.PIPELINE_DETAILS };

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;
	// Relay matches an id in any case but answers in lower case, the cache's key.
	const canonical = id.toLowerCase();
	if (id !== canonical) redirect(ROUTING_PATH.PIPELINE_DETAILS(canonical));

	return <PipelinePage id={id} />;
}

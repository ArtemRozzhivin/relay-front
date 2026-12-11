import type { JSX } from 'react';
import type { Metadata } from 'next';

import { PipelinePage } from '@/_pages/pipeline';

import { PAGE_TITLES } from '@/shared/config';

export const metadata: Metadata = { title: PAGE_TITLES.PIPELINE_DETAILS };

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;

	return <PipelinePage id={id} />;
}

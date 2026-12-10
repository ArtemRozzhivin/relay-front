import type { JSX } from 'react';
import type { Metadata } from 'next';

import { PipelinePage } from '@/_pages/pipeline';

export const metadata: Metadata = { title: 'Pipeline' };

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;

	return <PipelinePage id={id} />;
}

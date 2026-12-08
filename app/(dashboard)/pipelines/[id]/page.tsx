import type { JSX } from 'react';

import { PipelinePage } from '@/_pages/pipeline';

export default async function Page({
	params,
}: {
	params: Promise<{ id: string }>;
}): Promise<JSX.Element> {
	const { id } = await params;

	return <PipelinePage id={id} />;
}

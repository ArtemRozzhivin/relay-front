import type { JSX } from 'react';

import { PipelineLoading } from '@/_pages/pipeline';

// A dynamic route is prefetched only up to a loading boundary, and only when it has one.
export default function Loading(): JSX.Element {
	return <PipelineLoading />;
}

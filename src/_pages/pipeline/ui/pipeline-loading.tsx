import type { JSX } from 'react';

import { PageShell } from '@/shared/ui';

import { PipelineSkeleton } from './pipeline-skeleton';

export function PipelineLoading(): JSX.Element {
	return (
		<PageShell>
			<PipelineSkeleton />
		</PageShell>
	);
}

import type { JSX } from 'react';

import { Container } from '@/shared/ui';

import { PipelineSkeleton } from './pipeline-skeleton';

export function PipelineLoading(): JSX.Element {
	return (
		<main className="py-16">
			<Container className="flex flex-col gap-8">
				<PipelineSkeleton />
			</Container>
		</main>
	);
}

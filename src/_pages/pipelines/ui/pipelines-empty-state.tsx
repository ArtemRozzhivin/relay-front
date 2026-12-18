'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { SearchX } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, ClearFiltersButton, EmptyState } from '@/shared/ui';

import { PIPELINES_COPY } from '../config';

export function NoPipelinesYet(): JSX.Element {
	return (
		<EmptyState
			title={PIPELINES_COPY.noPipelines}
			description={PIPELINES_COPY.noPipelinesDescription}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						{PIPELINES_COPY.startImport}
					</Link>
				</Button>
			}
		/>
	);
}

type NoMatchingPipelinesProps = {
	onClearFilters: () => void;
};

export function NoMatchingPipelines({
	onClearFilters,
}: NoMatchingPipelinesProps): JSX.Element {
	return (
		<EmptyState
			icon={SearchX}
			title={PIPELINES_COPY.noMatchingPipelines}
			description={PIPELINES_COPY.noMatchingPipelinesDescription}
			action={<ClearFiltersButton onClick={onClearFilters} />}
		/>
	);
}

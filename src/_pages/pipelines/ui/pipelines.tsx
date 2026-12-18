'use client';

import type { JSX } from 'react';
import Link from 'next/link';
import { Upload } from 'lucide-react';

import { ROUTING_PATH } from '@/shared/config';
import { Button, PageShell, Panel, PanelToolbar } from '@/shared/ui';

import { PIPELINES_COPY } from '../config';
import { usePipelinesFilters } from '../model';
import { NoMatchingPipelines, NoPipelinesYet } from './pipelines-empty-state';
import { PipelinesFilterBar } from './pipelines-filter-bar';
import { PipelinesTable } from './pipelines-table';

export function PipelinesPage(): JSX.Element {
	const { filters, hasFilters, setStatus, clearFilters } =
		usePipelinesFilters();

	return (
		<PageShell
			title={PIPELINES_COPY.title}
			description={PIPELINES_COPY.description}
			action={
				<Button asChild>
					<Link href={ROUTING_PATH.IMPORTS.NEW}>
						<Upload aria-hidden="true" />
						{PIPELINES_COPY.newImport}
					</Link>
				</Button>
			}
		>
			<Panel>
				<PanelToolbar>
					<PipelinesFilterBar
						status={filters.status}
						onStatusChange={setStatus}
					/>
				</PanelToolbar>
				<PipelinesTable
					filters={filters}
					emptyState={
						hasFilters ? (
							<NoMatchingPipelines onClearFilters={clearFilters} />
						) : (
							<NoPipelinesYet />
						)
					}
				/>
			</Panel>
		</PageShell>
	);
}

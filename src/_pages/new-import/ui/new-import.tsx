'use client';

import type { JSX } from 'react';

import { useCurrentPipeline } from '@/features/find-current-pipeline';
import { StartImport } from '@/features/start-import';

import { useGetBilling } from '@/entities/billing';

import { PageShell } from '@/shared/ui';

import { NEW_IMPORT_COPY } from '../config';
import { CsvRules } from './csv-rules';
import { ReimportNotes } from './reimport-notes';
import { StoreUsage } from './store-usage';

export function NewImportPage(): JSX.Element {
	const { pipeline, isRunning } = useCurrentPipeline();
	const { billing } = useGetBilling();
	// While the lookup loads or after it fails nothing is held: the API refuses a second pipeline at submit.
	const runningPipelineId = isRunning && pipeline ? pipeline.id : null;
	// Likewise nothing is said of the plan without billing: the import's report lists any row it skipped.
	const storeCapacity = billing
		? { products: billing.usage.products, limit: billing.limits.products }
		: null;

	return (
		<PageShell
			title={NEW_IMPORT_COPY.title}
			description={NEW_IMPORT_COPY.intro}
		>
			{/* grid-cols-1, not the implicit auto track: that one grows to the preview table's width. */}
			<div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
				<StartImport
					header={billing ? <StoreUsage billing={billing} /> : null}
					runningPipelineId={runningPipelineId}
					storeCapacity={storeCapacity}
					className="xl:col-span-2"
				/>
				{/* Spans both rows, so Importing again sits under the upload and the order stays the flow's. */}
				<CsvRules className="xl:row-span-2" />
				<ReimportNotes className="xl:col-span-2" />
			</div>
		</PageShell>
	);
}

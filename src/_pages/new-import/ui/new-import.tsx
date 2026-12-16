'use client';

import type { JSX } from 'react';

import { useCurrentPipeline } from '@/features/find-current-pipeline';
import { StartImport } from '@/features/start-import';

import { useGetBilling } from '@/entities/billing';

import { PageShell } from '@/shared/ui';

import { NEW_IMPORT_COPY } from '../config';
import { CsvRules } from './csv-rules';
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
			<div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
				<div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
					{billing ? <StoreUsage billing={billing} /> : null}
					<StartImport
						runningPipelineId={runningPipelineId}
						storeCapacity={storeCapacity}
					/>
				</div>
				<CsvRules />
			</div>
		</PageShell>
	);
}

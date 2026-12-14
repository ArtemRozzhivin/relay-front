'use client';

import type { JSX } from 'react';

import { useCurrentPipeline } from '@/features/find-current-pipeline';
import { StartImport } from '@/features/start-import';

import { Container, H1, Text } from '@/shared/ui';

import { NEW_IMPORT_COPY } from '../config';
import { CsvRules } from './csv-rules';

export function NewImportPage(): JSX.Element {
	const { pipeline, isRunning } = useCurrentPipeline();
	// While the lookup loads or after it fails nothing is held: the API refuses a second pipeline at submit.
	const runningPipelineId = isRunning && pipeline ? pipeline.id : null;

	return (
		<main className="py-16">
			<Container className="flex flex-col gap-8">
				<div className="flex flex-col gap-2">
					<H1>{NEW_IMPORT_COPY.title}</H1>
					<Text variant="secondary">{NEW_IMPORT_COPY.intro}</Text>
				</div>
				{/* grid-cols-1, not the implicit auto track: that one grows to the preview table's width. */}
				<div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
					<StartImport
						runningPipelineId={runningPipelineId}
						className="lg:col-span-2"
					/>
					<CsvRules />
				</div>
			</Container>
		</main>
	);
}

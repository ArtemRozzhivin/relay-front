import type { JSX, ReactNode } from 'react';

import type { Job } from '@/entities/job';

import { ROUTING_PATH } from '@/shared/config';
import { Text, TextLink } from '@/shared/ui';

import { FAILED_JOBS_COPY } from '../config';

function ImportRetryWarning(): JSX.Element {
	return (
		<Text>
			{FAILED_JOBS_COPY.importRetryWarning}{' '}
			<TextLink href={ROUTING_PATH.IMPORTS.NEW}>
				{FAILED_JOBS_COPY.startNewImport}
			</TextLink>
			{FAILED_JOBS_COPY.startNewImportSuffix}
		</Text>
	);
}

// A list row can't tell a FAILED pipeline from one that finished with errors, so every pipeline import warns.
export function importRetryWarning(job: Job): ReactNode | undefined {
	if (job.type !== 'import.csv' || job.pipelineId === null) return undefined;
	return <ImportRetryWarning />;
}

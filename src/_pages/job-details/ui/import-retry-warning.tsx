import type { JSX } from 'react';
import Link from 'next/link';

import { ROUTING_PATH } from '@/shared/config';
import { Text } from '@/shared/ui';

import { JOB_DETAILS_COPY } from '../config';
import type { ImportRetryWarning as ImportRetryWarningKind } from '../model';

const WARNING_COPY: Record<ImportRetryWarningKind, string> = {
	'pipeline-failed': JOB_DETAILS_COPY.pipelineFailedWarning,
	'pipeline-may-have-failed': JOB_DETAILS_COPY.pipelineMayHaveFailedWarning,
};

type ImportRetryWarningProps = {
	kind: ImportRetryWarningKind;
};

export function ImportRetryWarning({
	kind,
}: ImportRetryWarningProps): JSX.Element {
	return (
		<Text>
			{WARNING_COPY[kind]}{' '}
			<Link
				href={ROUTING_PATH.IMPORTS.NEW}
				className="font-medium text-primary-text underline-offset-4 hover:underline"
			>
				{JOB_DETAILS_COPY.startNewImport}
			</Link>
			{JOB_DETAILS_COPY.startNewImportSuffix}
		</Text>
	);
}

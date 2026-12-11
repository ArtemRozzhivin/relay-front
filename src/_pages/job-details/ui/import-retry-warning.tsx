import type { JSX } from 'react';

import { ROUTING_PATH } from '@/shared/config';
import { Text, TextLink } from '@/shared/ui';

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
			<TextLink href={ROUTING_PATH.IMPORTS.NEW}>
				{JOB_DETAILS_COPY.startNewImport}
			</TextLink>
			{JOB_DETAILS_COPY.startNewImportSuffix}
		</Text>
	);
}

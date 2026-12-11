import type { JSX } from 'react';

import { ROUTING_PATH } from '@/shared/config';
import { Text, TextLink } from '@/shared/ui';

import {
	IMPORT_RETRY_WARNINGS,
	type ImportRetryWarningKind,
	START_NEW_IMPORT_COPY,
} from '../config';

type ImportRetryWarningProps = {
	kind: ImportRetryWarningKind;
};

export function ImportRetryWarning({
	kind,
}: ImportRetryWarningProps): JSX.Element {
	return (
		<Text>
			{IMPORT_RETRY_WARNINGS[kind]}{' '}
			<TextLink href={ROUTING_PATH.IMPORTS.NEW}>
				{START_NEW_IMPORT_COPY.link}
			</TextLink>
			{START_NEW_IMPORT_COPY.suffix}
		</Text>
	);
}

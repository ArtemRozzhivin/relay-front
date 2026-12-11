import type { JSX } from 'react';

import { ROUTING_PATH } from '@/shared/config';
import { TextLink } from '@/shared/ui';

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
	// No wrapper: the retry dialog reads it as its description, inside its own paragraph.
	return (
		<>
			{IMPORT_RETRY_WARNINGS[kind]}{' '}
			<TextLink href={ROUTING_PATH.IMPORTS.NEW}>
				{START_NEW_IMPORT_COPY.link}
			</TextLink>
			{START_NEW_IMPORT_COPY.suffix}
		</>
	);
}

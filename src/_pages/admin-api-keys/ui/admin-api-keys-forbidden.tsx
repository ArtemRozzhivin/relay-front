import type { JSX } from 'react';

import { API_ERROR_CODES, resolveErrorCopy } from '@/shared/config';
import { ErrorState, PageHeader, Panel } from '@/shared/ui';

import { ADMIN_API_KEYS_COPY } from '../config';

export function AdminApiKeysForbidden(): JSX.Element {
	return (
		<>
			<PageHeader title={ADMIN_API_KEYS_COPY.title} />
			<Panel>
				<ErrorState message={resolveErrorCopy(API_ERROR_CODES.FORBIDDEN)} />
			</Panel>
		</>
	);
}

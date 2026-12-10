import type { JSX } from 'react';

import { API_ERROR_CODES, resolveErrorCopy } from '@/shared/config';
import { ErrorState, H1 } from '@/shared/ui';

import { ADMIN_API_KEYS_COPY } from '../config';

export function AdminApiKeysForbidden(): JSX.Element {
	return (
		<>
			<H1>{ADMIN_API_KEYS_COPY.title}</H1>
			<ErrorState message={resolveErrorCopy(API_ERROR_CODES.FORBIDDEN)} />
		</>
	);
}

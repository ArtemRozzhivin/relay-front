import type { JSX } from 'react';

import { API_ERROR_CODES, resolveErrorCopy } from '@/shared/config';
import { ErrorState } from '@/shared/ui';

export function AdminApiKeysForbidden(): JSX.Element {
	return <ErrorState message={resolveErrorCopy(API_ERROR_CODES.FORBIDDEN)} />;
}

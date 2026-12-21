import type { JSX } from 'react';

import { PageLoading } from '@/shared/ui';

// Fills the form's place, no taller, so the title above it stays put when the form arrives.
export function AuthFormLoading(): JSX.Element {
	return <PageLoading className="min-h-40 flex-1" />;
}

import type { JSX } from 'react';

import { NETWORK_ERROR_MESSAGE } from '@/shared/config';
import { ErrorState } from '@/shared/ui';

export type StartupUnavailableProps = { onRetry: () => void };

export function StartupUnavailable({
	onRetry,
}: StartupUnavailableProps): JSX.Element {
	return (
		<main className="flex min-h-screen items-center justify-center p-6">
			<ErrorState message={NETWORK_ERROR_MESSAGE} onRetry={onRetry} />
		</main>
	);
}

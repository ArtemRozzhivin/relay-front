import type { JSX, ReactNode } from 'react';

import { rateLimitWait } from '@/shared/api';
import type { RelayError } from '@/shared/types';
import { ErrorState } from '@/shared/ui';

type CardStateProps<TData> = {
	data: TData | null;
	isLoading: boolean;
	error: RelayError | null;
	onRetry: () => void;
	loading: ReactNode;
	empty: ReactNode;
	children: (data: TData) => ReactNode;
};

export function CardState<TData>({
	data,
	isLoading,
	error,
	onRetry,
	loading,
	empty,
	children,
}: CardStateProps<TData>): JSX.Element {
	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={onRetry}
		/>
	) : null;

	if (data !== null) {
		return (
			<>
				{children(data)}
				{errorState}
			</>
		);
	}
	if (isLoading) return <>{loading}</>;
	return <>{errorState ?? empty}</>;
}

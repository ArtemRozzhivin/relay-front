import { type JSX } from 'react';

import { cn } from '@/shared/lib';

import { LoadingSpinner } from '../spinner';

interface PageLoadingProps {
	text?: string;
	className?: string;
}

export function PageLoading({
	text = 'Loading...',
	className,
}: PageLoadingProps): JSX.Element {
	return (
		<div
			className={cn(
				'flex min-h-96 items-center justify-center text-sm text-foreground',
				className,
			)}
			aria-live="polite"
		>
			<LoadingSpinner size="lg" text={text} variant="brand" />
		</div>
	);
}

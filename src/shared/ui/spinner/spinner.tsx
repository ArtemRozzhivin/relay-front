import type { JSX } from 'react';

import { cn } from '@/shared/lib';

import { LoadingAnnouncer } from '../status-announcer';
import { Text } from '../text';

const DEFAULT_LABEL = 'Loading';

interface LoadingSpinnerProps {
	size?: 'sm' | 'md' | 'lg';
	variant?: 'brand' | 'dark' | 'success' | 'white';
	text?: string;
}

const sizeClasses = {
	sm: 'size-4',
	md: 'size-8',
	lg: 'size-12',
} as const;

const variantClasses = {
	brand: 'border-t-primary',
	dark: 'border-t-foreground',
	success: 'border-t-success',
	white: 'border-t-primary-foreground',
} as const;

export const LoadingSpinner = ({
	size = 'md',
	variant = 'brand',
	text,
}: LoadingSpinnerProps): JSX.Element => {
	return (
		<div className="flex flex-col items-center justify-center gap-3">
			<div
				data-slot="spinner"
				aria-hidden="true"
				className={cn(
					'rounded-full border-4 border-muted motion-safe:animate-spin',
					sizeClasses[size],
					variantClasses[variant],
				)}
			/>
			{text ? (
				<Text size="sm" variant="secondary" aria-hidden="true">
					{text}
				</Text>
			) : null}
			<LoadingAnnouncer label={text ?? DEFAULT_LABEL} />
		</div>
	);
};

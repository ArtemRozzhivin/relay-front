import { JSX } from 'react';

import { cn } from '@/shared/lib';

import { Text } from '../text';

interface LoadingSpinnerProps {
	size?: 'sm' | 'md' | 'lg';
	/** `white` is for a spinner drawn on a brand (primary) fill. */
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
				className={cn(
					'animate-spin rounded-full border-4 border-muted',
					sizeClasses[size],
					variantClasses[variant],
				)}
				role="status"
				aria-label="Loading"
			/>
			{text && (
				<Text size="sm" variant="secondary">
					{text}
				</Text>
			)}
		</div>
	);
};

export const LoadingPage = (): JSX.Element => {
	return (
		<div className="flex min-h-screen items-center justify-center bg-background">
			<LoadingSpinner size="lg" text="Loading..." />
		</div>
	);
};

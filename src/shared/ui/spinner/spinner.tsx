'use client';

import { type JSX, useEffect, useRef } from 'react';

import { cn } from '@/shared/lib';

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
	const statusRef = useRef<HTMLSpanElement>(null);
	const label = text ?? DEFAULT_LABEL;

	useEffect(() => {
		// Written after mount: a live region that appears with its text already inside isn't read out.
		if (statusRef.current) statusRef.current.textContent = label;
	}, [label]);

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
			<span ref={statusRef} role="status" className="sr-only" />
		</div>
	);
};

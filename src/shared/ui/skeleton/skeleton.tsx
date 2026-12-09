import { type JSX } from 'react';

import { cn } from '@/shared/lib/utils';

function Skeleton({
	className,
	...props
}: React.ComponentProps<'div'>): JSX.Element {
	return (
		<div
			data-slot="skeleton"
			className={cn('rounded-md bg-muted motion-safe:animate-pulse', className)}
			{...props}
		/>
	);
}

export { Skeleton };

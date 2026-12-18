import { type HTMLAttributes, type JSX, type ReactNode } from 'react';

import { cn } from '@/shared/lib';

interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
	children: ReactNode;
}

// Left-aligned under the top bar: on a wide screen the spare width falls to the right, not both sides.
export function Container({
	children,
	className,
	...props
}: ContainerProps): JSX.Element {
	return (
		<div className="px-4 md:px-6">
			<div className={cn('w-full max-w-container', className)} {...props}>
				{children}
			</div>
		</div>
	);
}

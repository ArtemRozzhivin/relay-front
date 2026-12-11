import type { ComponentProps, JSX } from 'react';
import Link from 'next/link';

import { cn } from '@/shared/lib';

export function TextLink({
	className,
	...props
}: ComponentProps<typeof Link>): JSX.Element {
	return (
		<Link
			{...props}
			data-slot="text-link"
			className={cn(
				'font-medium text-primary-text underline underline-offset-4',
				className,
			)}
		/>
	);
}

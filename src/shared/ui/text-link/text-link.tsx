import type { ComponentProps, JSX } from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib';

const textLinkVariants = cva(
	'font-medium text-primary-text underline-offset-4',
	{
		variants: {
			underline: {
				always: 'underline',
				hover: 'hover:underline',
			},
		},
		defaultVariants: { underline: 'always' },
	},
);

type TextLinkProps = ComponentProps<typeof Link> &
	VariantProps<typeof textLinkVariants>;

export function TextLink({
	underline,
	className,
	...props
}: TextLinkProps): JSX.Element {
	return (
		<Link
			{...props}
			data-slot="text-link"
			className={cn(textLinkVariants({ underline }), className)}
		/>
	);
}

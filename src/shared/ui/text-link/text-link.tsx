import type { ComponentProps, JSX } from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib';

// ink names a row's own subject (a job, a product), so the cobalt links beside it read as actions.
const textLinkVariants = cva('font-medium underline-offset-4', {
	variants: {
		underline: {
			always: 'underline',
			hover: 'hover:underline',
		},
		tone: {
			link: 'text-primary-text',
			ink: 'text-foreground',
		},
	},
	defaultVariants: { underline: 'always', tone: 'link' },
});

type TextLinkProps = ComponentProps<typeof Link> &
	VariantProps<typeof textLinkVariants>;

export function TextLink({
	underline,
	tone,
	className,
	...props
}: TextLinkProps): JSX.Element {
	return (
		<Link
			{...props}
			data-slot="text-link"
			className={cn(textLinkVariants({ underline, tone }), className)}
		/>
	);
}

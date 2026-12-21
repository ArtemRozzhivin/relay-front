import type { JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Image as ImageIcon, type LucideIcon } from 'lucide-react';

import { cn } from '@/shared/lib';

const imagePlaceholderVariants = cva(
	'flex size-full items-center justify-center',
	{
		variants: {
			variant: {
				filled: 'bg-muted',
				empty: 'bg-transparent',
			},
		},
		defaultVariants: { variant: 'filled' },
	},
);

interface ImagePlaceholderProps extends VariantProps<
	typeof imagePlaceholderVariants
> {
	className?: string;
	iconClassName?: string;
	icon?: LucideIcon;
}

export function ImagePlaceholder({
	variant,
	className,
	iconClassName,
	icon: Icon = ImageIcon,
}: ImagePlaceholderProps): JSX.Element {
	return (
		<div
			aria-hidden
			className={cn(imagePlaceholderVariants({ variant }), className)}
		>
			<Icon
				className={cn('size-6 text-muted-foreground', iconClassName)}
				aria-hidden
			/>
		</div>
	);
}

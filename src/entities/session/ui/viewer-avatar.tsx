import type { JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib';

const viewerAvatarVariants = cva(
	'flex shrink-0 items-center justify-center rounded-full bg-sidebar-accent font-semibold text-sidebar-accent-foreground uppercase',
	{
		variants: {
			size: {
				sm: 'size-6 text-body-xs',
				md: 'size-10 text-body-md',
			},
		},
		defaultVariants: { size: 'sm' },
	},
);

type ViewerAvatarProps = VariantProps<typeof viewerAvatarVariants> & {
	email: string;
	className?: string;
};

export function ViewerAvatar({
	email,
	size,
	className,
}: ViewerAvatarProps): JSX.Element {
	return (
		<span
			aria-hidden="true"
			className={cn(viewerAvatarVariants({ size }), className)}
		>
			{email.charAt(0)}
		</span>
	);
}

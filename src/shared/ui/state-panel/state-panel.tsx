import type { ComponentProps, JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/shared/lib';

import { Text } from '../text';

const statePanelVariants = cva('flex flex-col', {
	variants: {
		size: {
			default: 'items-center gap-3 px-6 py-10 text-center',
			compact: 'max-w-xs items-start gap-1 text-left whitespace-normal',
		},
	},
	defaultVariants: { size: 'default' },
});

export type StatePanelSize = NonNullable<
	VariantProps<typeof statePanelVariants>['size']
>;

type StatePanelProps = ComponentProps<'div'> & {
	icon: LucideIcon;
	tone?: 'muted' | 'destructive';
	title?: string;
	titleAs?: 'p' | 'h1' | 'h2';
	size?: StatePanelSize;
};

export function StatePanel({
	icon: Icon,
	tone = 'muted',
	title,
	titleAs = 'p',
	size = 'default',
	className,
	children,
	...props
}: StatePanelProps): JSX.Element {
	const isCompact = size === 'compact';
	const toneText =
		tone === 'destructive' ? 'text-destructive-text' : 'text-muted-foreground';

	return (
		<div
			{...props}
			data-size={size}
			className={cn(statePanelVariants({ size }), className)}
		>
			{isCompact ? null : (
				<Icon aria-hidden="true" className={cn('size-8', toneText)} />
			)}
			{title ? (
				<Text
					as={titleAs}
					size={isCompact ? 'xs' : 'md'}
					className={cn('font-medium', isCompact && toneText)}
				>
					{title}
				</Text>
			) : null}
			{children}
		</div>
	);
}

import type { HTMLAttributes, JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib';

import { Text } from '../text';

// text-body-xl brings no line height, so without its own a figure would be as tall as its card's text.
const figureVariants = cva('font-semibold tabular-nums', {
	variants: {
		size: {
			default: 'leading-7.5',
			lg: 'leading-8 tracking-tight font-stretch-90%',
		},
		tone: {
			default: '',
			destructive: 'text-destructive-text',
		},
	},
	defaultVariants: { size: 'default', tone: 'default' },
});

const TEXT_SIZE = { default: 'xl', lg: '4xl' } as const;

type FigureProps = HTMLAttributes<HTMLSpanElement> &
	VariantProps<typeof figureVariants>;

export function Figure({
	size = 'default',
	tone,
	className,
	...props
}: FigureProps): JSX.Element {
	return (
		<Text
			as="span"
			size={TEXT_SIZE[size ?? 'default']}
			data-slot="figure"
			className={cn(figureVariants({ size, tone }), className)}
			{...props}
		/>
	);
}

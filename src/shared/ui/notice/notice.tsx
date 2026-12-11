import type { ComponentProps, JSX } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/shared/lib';

import { Text } from '../text';

const noticeVariants = cva('rounded-lg px-3 py-2', {
	variants: {
		tone: {
			muted: 'bg-muted',
			destructive: 'border border-destructive/30 bg-destructive/10',
		},
	},
	defaultVariants: { tone: 'muted' },
});

const noticeTextVariants = cva('', {
	variants: {
		tone: {
			muted: '',
			destructive: 'text-destructive-text',
		},
	},
	defaultVariants: { tone: 'muted' },
});

type NoticeProps = ComponentProps<'div'> & VariantProps<typeof noticeVariants>;

export function Notice({
	tone,
	className,
	children,
	...props
}: NoticeProps): JSX.Element {
	return (
		<div
			{...props}
			data-slot="notice"
			data-tone={tone ?? 'muted'}
			className={cn(noticeVariants({ tone }), className)}
		>
			<Text className={noticeTextVariants({ tone })}>{children}</Text>
		</div>
	);
}

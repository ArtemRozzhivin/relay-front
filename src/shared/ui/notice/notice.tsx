import type { ComponentProps, JSX, ReactNode } from 'react';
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

type NoticeProps = ComponentProps<'div'> &
	VariantProps<typeof noticeVariants> & {
		icon?: ReactNode;
	};

export function Notice({
	tone,
	icon,
	className,
	children,
	...props
}: NoticeProps): JSX.Element {
	return (
		<div
			{...props}
			data-slot="notice"
			data-tone={tone ?? 'muted'}
			className={cn(
				noticeVariants({ tone }),
				icon !== undefined && 'flex items-start gap-2',
				className,
			)}
		>
			{icon === undefined ? null : (
				// One text line high, so the icon centres on the first line however many lines follow.
				<span
					data-slot="notice-icon"
					className="flex h-5 shrink-0 items-center"
				>
					{icon}
				</span>
			)}
			<Text className={cn(noticeTextVariants({ tone }), 'min-w-0')}>
				{children}
			</Text>
		</div>
	);
}

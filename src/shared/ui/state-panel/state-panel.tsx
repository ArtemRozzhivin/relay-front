import type { ComponentProps, JSX } from 'react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/shared/lib';

import { Text } from '../text';

type StatePanelProps = ComponentProps<'div'> & {
	icon: LucideIcon;
	tone?: 'muted' | 'destructive';
	title?: string;
	titleAs?: 'p' | 'h1' | 'h2';
};

export function StatePanel({
	icon: Icon,
	tone = 'muted',
	title,
	titleAs = 'p',
	className,
	children,
	...props
}: StatePanelProps): JSX.Element {
	return (
		<div
			{...props}
			className={cn(
				'flex flex-col items-center gap-3 px-6 py-10 text-center',
				className,
			)}
		>
			<Icon
				aria-hidden="true"
				className={cn(
					'size-8',
					tone === 'destructive'
						? 'text-destructive-text'
						: 'text-muted-foreground',
				)}
			/>
			{title ? (
				<Text as={titleAs} size="md" className="font-medium">
					{title}
				</Text>
			) : null}
			{children}
		</div>
	);
}

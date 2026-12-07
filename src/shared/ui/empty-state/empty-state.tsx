import type { JSX, ReactNode } from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';

import { cn } from '@/shared/lib';

import { Text } from '../text';

interface EmptyStateProps {
	title: string;
	description?: string;
	icon?: LucideIcon;
	action?: ReactNode;
	className?: string;
}

export function EmptyState({
	title,
	description,
	icon: Icon = Inbox,
	action,
	className,
}: EmptyStateProps): JSX.Element {
	return (
		<div
			data-slot="empty-state"
			className={cn(
				'flex flex-col items-center gap-3 px-6 py-10 text-center',
				className,
			)}
		>
			<Icon aria-hidden="true" className="size-8 text-muted-foreground" />
			<Text size="md" className="font-medium">
				{title}
			</Text>
			{description ? (
				<Text size="sm" variant="secondary">
					{description}
				</Text>
			) : null}
			{action}
		</div>
	);
}

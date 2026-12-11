import type { JSX, ReactNode } from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';

import { StatePanel } from '../state-panel';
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
	icon = Inbox,
	action,
	className,
}: EmptyStateProps): JSX.Element {
	return (
		<StatePanel
			data-slot="empty-state"
			icon={icon}
			title={title}
			className={className}
		>
			{description ? (
				<Text size="sm" variant="secondary">
					{description}
				</Text>
			) : null}
			{action}
		</StatePanel>
	);
}

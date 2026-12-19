import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Badge } from '@/shared/ui';

interface TagChipsProps {
	tags: readonly string[];
	variant?: 'chips' | 'line';
	className?: string;
}

export function TagChips({
	tags,
	variant = 'chips',
	className,
}: TagChipsProps): JSX.Element | null {
	if (tags.length === 0) return null;

	if (variant === 'line') {
		return (
			<ul
				aria-label="Tags"
				className={cn(
					'min-w-0 truncate text-body-xs text-muted-foreground',
					className,
				)}
			>
				{tags.map((tag, index) => (
					<li key={`${index}-${tag}`} className="inline">
						{index < tags.length - 1 ? `${tag}, ` : tag}
					</li>
				))}
			</ul>
		);
	}

	return (
		<ul aria-label="Tags" className={cn('flex flex-wrap gap-1', className)}>
			{tags.map((tag, index) => (
				<li key={`${index}-${tag}`}>
					<Badge variant="outline">{tag}</Badge>
				</li>
			))}
		</ul>
	);
}

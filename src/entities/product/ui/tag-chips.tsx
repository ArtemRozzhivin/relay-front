import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Badge } from '@/shared/ui';

interface TagChipsProps {
	tags: readonly string[];
	className?: string;
}

export function TagChips({
	tags,
	className,
}: TagChipsProps): JSX.Element | null {
	if (tags.length === 0) return null;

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

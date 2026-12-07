import type { JSX } from 'react';

import { Badge } from '@/shared/ui';

import { CATEGORY_LABELS } from '../config/product-labels';
import type { Category } from '../model/category';

interface CategoryBadgeProps {
	category: Category;
	className?: string;
}

export function CategoryBadge({
	category,
	className,
}: CategoryBadgeProps): JSX.Element {
	return (
		<Badge variant="secondary" className={className}>
			{/* Covers a category the API adds after this build. */}
			{CATEGORY_LABELS[category] ?? category}
		</Badge>
	);
}

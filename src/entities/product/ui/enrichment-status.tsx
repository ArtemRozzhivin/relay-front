import type { JSX } from 'react';

import { cn } from '@/shared/lib';

import { enrichmentView } from '../lib/enrichment-view';
import type { Product } from '../model/product';
import { CategoryBadge } from './category-badge';
import { type ReasonDisplay, StatusWithReason } from './status-with-reason';
import { TagChips } from './tag-chips';

interface EnrichmentStatusProps {
	enrichment: Product['enrichment'];
	reasonAs?: ReasonDisplay;
	className?: string;
}

export function EnrichmentStatus({
	enrichment,
	reasonAs = 'tooltip',
	className,
}: EnrichmentStatusProps): JSX.Element {
	const { category, tags, label, tone, reason } = enrichmentView({
		enrichment,
	});

	if (category !== null) {
		return (
			<div className={cn('flex flex-wrap items-center gap-1', className)}>
				<CategoryBadge category={category} />
				<TagChips tags={tags} />
			</div>
		);
	}

	return (
		<StatusWithReason
			label={label}
			tone={tone}
			reason={reason}
			reasonAs={reasonAs}
			className={className}
		/>
	);
}

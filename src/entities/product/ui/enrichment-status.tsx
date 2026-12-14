import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Badge, StatusBadge, type StatusDetailDisplay } from '@/shared/ui';

import { enrichmentView } from '../lib/enrichment-view';
import type { Product } from '../model/product';
import { TagChips } from './tag-chips';

interface EnrichmentStatusProps {
	enrichment: Product['enrichment'];
	reasonAs?: StatusDetailDisplay;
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
				<Badge variant="secondary">{label}</Badge>
				<TagChips tags={tags} />
			</div>
		);
	}

	return (
		<StatusBadge
			label={label}
			tone={tone}
			detail={reason}
			detailAs={reasonAs}
			className={className}
		/>
	);
}

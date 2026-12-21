import type { JSX } from 'react';
import { cva } from 'class-variance-authority';

import { cn } from '@/shared/lib';
import { Badge, StatusBadge, type StatusDetailDisplay } from '@/shared/ui';

import { enrichmentView } from '../lib/enrichment-view';
import type { Product } from '../model/product';
import { TagChips } from './tag-chips';

const enrichedLayout = cva('flex items-center', {
	variants: { tagsAs: { chips: 'flex-wrap gap-1', line: 'gap-2' } },
	defaultVariants: { tagsAs: 'chips' },
});

interface EnrichmentStatusProps {
	enrichment: Product['enrichment'];
	reasonAs?: StatusDetailDisplay;
	tagsAs?: 'chips' | 'line';
	className?: string;
}

export function EnrichmentStatus({
	enrichment,
	reasonAs = 'tooltip',
	tagsAs = 'chips',
	className,
}: EnrichmentStatusProps): JSX.Element {
	const { category, tags, label, tone, reason } = enrichmentView({
		enrichment,
	});

	if (category !== null) {
		return (
			<div className={cn(enrichedLayout({ tagsAs }), className)}>
				<Badge variant="secondary">{label}</Badge>
				<TagChips tags={tags} tagsAs={tagsAs} />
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

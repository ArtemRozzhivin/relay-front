import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Badge, StatusBadge, type StatusDetailDisplay } from '@/shared/ui';

import { enrichmentView } from '../lib/enrichment-view';
import type { Product } from '../model/product';
import { TagChips } from './tag-chips';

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
			<div
				className={cn(
					'flex items-center',
					tagsAs === 'chips' ? 'flex-wrap gap-1' : 'gap-2',
					className,
				)}
			>
				<Badge variant="secondary">{label}</Badge>
				<TagChips tags={tags} variant={tagsAs} />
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

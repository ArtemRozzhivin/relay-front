import type { JSX } from 'react';

import { cn } from '@/shared/lib';

import { Badge, type BadgeTone } from '../badge';
import { Text } from '../text';
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip';

export type StatusDetailDisplay = 'text' | 'tooltip';

interface StatusBadgeProps {
	label: string;
	tone: BadgeTone;
	detail?: string | null;
	detailAs?: StatusDetailDisplay;
	className?: string;
}

export function StatusBadge({
	label,
	tone,
	detail = null,
	detailAs = 'text',
	className,
}: StatusBadgeProps): JSX.Element {
	if (detail === null) {
		return (
			<Badge tone={tone} className={className}>
				{label}
			</Badge>
		);
	}

	if (detailAs === 'text') {
		return (
			<span className={cn('inline-flex flex-col items-start gap-1', className)}>
				<Badge tone={tone}>{label}</Badge>
				<Text
					as="span"
					size="xs"
					variant="secondary"
					className="whitespace-normal wrap-anywhere"
				>
					{detail}
				</Text>
			</span>
		);
	}

	// Not a control, so a tap reaches what holds the badge, such as a clickable row.
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Badge tone={tone} className={cn('cursor-help', className)}>
					{label}
					<span className="sr-only">{`: ${detail}`}</span>
				</Badge>
			</TooltipTrigger>
			<TooltipContent className="wrap-anywhere">{detail}</TooltipContent>
		</Tooltip>
	);
}

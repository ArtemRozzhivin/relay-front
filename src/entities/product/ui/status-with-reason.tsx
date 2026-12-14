import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import {
	Badge,
	type BadgeTone,
	Text,
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/shared/ui';

export type ReasonDisplay = 'tooltip' | 'text';

interface StatusWithReasonProps {
	label: string;
	tone: BadgeTone;
	reason: string | null;
	reasonAs: ReasonDisplay;
	className?: string;
}

export function StatusWithReason({
	label,
	tone,
	reason,
	reasonAs,
	className,
}: StatusWithReasonProps): JSX.Element {
	if (reason === null) {
		return (
			<Badge tone={tone} className={className}>
				{label}
			</Badge>
		);
	}

	if (reasonAs === 'text') {
		return (
			<span className={cn('inline-flex flex-col items-start gap-1', className)}>
				<Badge tone={tone}>{label}</Badge>
				<Text as="span" size="xs" variant="secondary">
					{reason}
				</Text>
			</span>
		);
	}

	// Not a control, so a tap reaches the row, whose dialog writes the reason out.
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<Badge tone={tone} className={cn('cursor-help', className)}>
					{label}
					<span className="sr-only">{`: ${reason}`}</span>
				</Badge>
			</TooltipTrigger>
			<TooltipContent>{reason}</TooltipContent>
		</Tooltip>
	);
}

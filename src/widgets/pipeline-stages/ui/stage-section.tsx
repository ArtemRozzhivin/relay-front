import type { JSX, ReactNode } from 'react';

import { cn } from '@/shared/lib';
import { H3 } from '@/shared/ui';

import type { PipelineStage } from '../lib';

type StageSectionProps = {
	stage: PipelineStage;
	className?: string;
	children?: ReactNode;
};

export function StageSection({
	stage,
	className,
	children,
}: StageSectionProps): JSX.Element {
	return (
		<li
			data-stage={stage.key}
			className={cn('flex min-w-0 flex-col gap-2 border-border p-4', className)}
		>
			<H3>{stage.title}</H3>
			{children}
		</li>
	);
}

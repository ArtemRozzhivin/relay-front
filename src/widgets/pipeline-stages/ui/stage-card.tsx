import type { JSX, ReactNode } from 'react';

import {
	Badge,
	Card,
	CardAction,
	CardContent,
	CardHeader,
	CardTitle,
	H3,
} from '@/shared/ui';

import type { PipelineStage } from '../lib';

type StageCardProps = {
	stage: PipelineStage;
	children?: ReactNode;
};

export function StageCard({ stage, children }: StageCardProps): JSX.Element {
	return (
		<Card size="sm" className="h-full">
			<CardHeader>
				<CardTitle>
					<H3 className="text-base">{stage.title}</H3>
				</CardTitle>
				<CardAction>
					<Badge tone={stage.tone}>{stage.label}</Badge>
				</CardAction>
			</CardHeader>
			{children ? (
				<CardContent className="flex flex-col gap-3">{children}</CardContent>
			) : null}
		</Card>
	);
}

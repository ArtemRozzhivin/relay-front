'use client';

import type { JSX } from 'react';
import Link from 'next/link';

import { PLAN_NAMES, useGetBilling } from '@/entities/billing';

import { ROUTING_PATH } from '@/shared/config';
import { cn, formatCount } from '@/shared/lib';
import { Progress, Text } from '@/shared/ui';

import { PLAN_METER_COPY as COPY } from '../config';

type PlanMeterProps = {
	className?: string;
};

// Nothing until billing loads, and nothing on an error: the plan is a glance, not a page.
export function PlanMeter({ className }: PlanMeterProps): JSX.Element | null {
	const { billing } = useGetBilling();

	if (billing === undefined) return null;

	const used = billing.usage.aiProducts;
	const limit = billing.limits.aiProductsPerMonth;
	const isOver = used > limit;

	return (
		<div className={cn('border-t border-sidebar-border p-3', className)}>
			<Link
				href={ROUTING_PATH.SETTINGS.BILLING}
				className="flex flex-col gap-2 rounded-sm px-2.5 py-2 transition-colors hover:bg-accent focus-visible:-outline-offset-2 focus-visible:outline-sidebar-ring"
			>
				<span className="flex items-baseline justify-between gap-2">
					<Text as="span" size="xs" className="font-medium">
						{COPY.plan(PLAN_NAMES[billing.plan])}
					</Text>
					<span className="sr-only">, </span>
					<Text
						as="span"
						size="xs"
						variant="secondary"
						className={cn('tabular-nums', isOver && 'text-destructive-text')}
					>
						{`${formatCount(used)} of ${formatCount(limit)}`}
					</Text>
				</span>
				<Progress
					aria-hidden="true"
					value={Math.min(used, limit)}
					max={limit}
					tone={isOver ? 'failed' : 'primary'}
				/>
				<Text as="span" size="xs" variant="secondary">
					{` ${COPY.aiProducts}`}
				</Text>
			</Link>
		</div>
	);
}

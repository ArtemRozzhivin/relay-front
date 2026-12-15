'use client';

import type { JSX } from 'react';

import { PLAN_NAMES, UsageMeter, useGetBilling } from '@/entities/billing';

import { ROUTING_PATH } from '@/shared/config';
import { SectionCard, Text } from '@/shared/ui';

import { aiResetsOn, OVERVIEW_COPY as COPY } from '../config';
import { SectionLink } from './section-link';

const HEADING_ID = 'overview-plan';

// No loading or error state of its own: billing never takes the overview down with it.
export function PlanCard(): JSX.Element | null {
	const { billing } = useGetBilling();

	if (billing === undefined) return null;

	const { plan, limits, usage } = billing;

	return (
		<SectionCard
			headingId={HEADING_ID}
			title={COPY.plan}
			action={
				<SectionLink href={ROUTING_PATH.SETTINGS.BILLING}>
					{COPY.viewBilling}
				</SectionLink>
			}
		>
			<Text size="2xl" className="font-semibold">
				{PLAN_NAMES[plan]}
			</Text>
			<UsageMeter
				label={COPY.aiProducts}
				used={usage.aiProducts}
				limit={limits.aiProductsPerMonth}
				note={
					<Text size="sm" variant="secondary">
						{aiResetsOn(usage.aiResetsAt)}
					</Text>
				}
			/>
		</SectionCard>
	);
}

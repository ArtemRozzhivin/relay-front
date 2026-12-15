'use client';

import type { JSX } from 'react';
import { LoaderCircle } from 'lucide-react';

import { ManageBilling } from '@/features/manage-billing';
import { UpgradePlan } from '@/features/upgrade-plan';

import type { Billing } from '@/entities/billing';

import { Badge, Notice, SectionCard, Text } from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';
import { planCardView } from '../lib';
import { type UpgradeNotice, useHeadingFocusRescue } from '../model';

const PLAN_HEADING_ID = 'billing-plan-heading';

interface PlanCardProps {
	billing: Billing;
	upgradeNotice: UpgradeNotice;
	onAlreadySubscribed: () => void;
}

function UpgradeNoticeLine({
	notice,
}: {
	notice: NonNullable<UpgradeNotice>;
}): JSX.Element {
	if (notice === 'slow') return <Notice>{COPY.upgradeSlow}</Notice>;

	return (
		<Notice>
			<span className="inline-flex items-center gap-2">
				<LoaderCircle
					aria-hidden="true"
					className="size-4 shrink-0 motion-safe:animate-spin"
				/>
				{COPY.upgrading}
			</span>
		</Notice>
	);
}

export function PlanCard({
	billing,
	upgradeNotice,
	onAlreadySubscribed,
}: PlanCardProps): JSX.Element {
	const view = planCardView(billing);
	const rescueFocus = useHeadingFocusRescue<HTMLDivElement>(PLAN_HEADING_ID);

	return (
		<SectionCard
			headingId={PLAN_HEADING_ID}
			title={view.title}
			description={view.dateLine ?? undefined}
		>
			{view.isBillingOff ? <Notice>{COPY.billingOff}</Notice> : null}
			{view.warning ? <Notice tone="destructive">{view.warning}</Notice> : null}
			{upgradeNotice ? <UpgradeNoticeLine notice={upgradeNotice} /> : null}
			{view.canUpgrade || view.canManage ? (
				<div className="flex flex-col gap-4">
					{view.canUpgrade ? (
						<div ref={rescueFocus} className="flex flex-col gap-2">
							<div className="flex flex-wrap items-center gap-3">
								<UpgradePlan onAlreadySubscribed={onAlreadySubscribed} />
								<Badge variant="outline">{COPY.testMode}</Badge>
							</div>
							<Text size="xs" variant="secondary">
								{COPY.testModeNote}
							</Text>
						</div>
					) : null}
					{view.canManage ? (
						<div ref={rescueFocus} className="self-start">
							<ManageBilling />
						</div>
					) : null}
				</div>
			) : null}
		</SectionCard>
	);
}

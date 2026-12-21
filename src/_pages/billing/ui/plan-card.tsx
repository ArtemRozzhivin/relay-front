'use client';

import type { JSX, ReactNode } from 'react';
import { LoaderCircle } from 'lucide-react';

import { ManageBilling } from '@/features/manage-billing';
import { UpgradePlan } from '@/features/upgrade-plan';

import type { Billing } from '@/entities/billing';

import {
	Badge,
	Notice,
	Panel,
	PanelBody,
	PanelHeader,
	Text,
} from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';
import { type PlanCardView, planCardView, usageMeters } from '../lib';
import { type UpgradeNotice, useHeadingFocusRescue } from '../model';
import { UsageStrip } from './usage-strip';

const PLAN_HEADING_ID = 'billing-plan-heading';

export const PLAN_HEADER_CLASS_NAME = 'min-h-15 items-center';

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
		<Notice
			icon={
				<LoaderCircle
					aria-hidden="true"
					className="size-4 text-signal-text motion-safe:animate-spin"
				/>
			}
		>
			{COPY.upgrading}
		</Notice>
	);
}

function planNotices(
	view: PlanCardView,
	upgradeNotice: UpgradeNotice,
): ReactNode[] {
	const notices: ReactNode[] = [];
	if (view.isBillingOff) {
		notices.push(<Notice key="billing-off">{COPY.billingOff}</Notice>);
	}
	if (view.warning) {
		notices.push(
			<Notice key="warning" tone="destructive">
				{view.warning}
			</Notice>,
		);
	}
	if (upgradeNotice) {
		notices.push(<UpgradeNoticeLine key="upgrade" notice={upgradeNotice} />);
	}
	return notices;
}

function planFootnote(view: PlanCardView): string | null {
	if (view.canUpgrade) return COPY.testModeNote;
	if (view.canManage) return COPY.manageNote;
	return null;
}

export function PlanCard({
	billing,
	upgradeNotice,
	onAlreadySubscribed,
}: PlanCardProps): JSX.Element {
	const view = planCardView(billing);
	const rescueFocus = useHeadingFocusRescue<HTMLDivElement>(PLAN_HEADING_ID);
	const notices = planNotices(view, upgradeNotice);
	const footnote = planFootnote(view);

	return (
		<Panel as="section" aria-labelledby={PLAN_HEADING_ID}>
			<PanelHeader
				headingId={PLAN_HEADING_ID}
				title={view.title}
				description={view.dateLine ?? undefined}
				className={PLAN_HEADER_CLASS_NAME}
				action={
					view.canUpgrade || view.canManage ? (
						<>
							{view.canManage ? (
								<div ref={rescueFocus}>
									<ManageBilling />
								</div>
							) : null}
							{view.canUpgrade ? (
								<div
									ref={rescueFocus}
									className="flex flex-wrap items-center gap-2"
								>
									<Badge variant="outline">{COPY.testMode}</Badge>
									<UpgradePlan onAlreadySubscribed={onAlreadySubscribed} />
								</div>
							) : null}
						</>
					) : undefined
				}
			/>
			{notices.length > 0 ? (
				<PanelBody className="gap-2 border-b border-border py-3">
					{notices}
				</PanelBody>
			) : null}
			<UsageStrip meters={usageMeters(billing)} />
			{footnote ? (
				<PanelBody className="border-t border-border bg-muted/40 py-3">
					<Text size="xs" variant="secondary">
						{footnote}
					</Text>
				</PanelBody>
			) : null}
		</Panel>
	);
}

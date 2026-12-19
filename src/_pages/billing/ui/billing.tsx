'use client';

import type { JSX } from 'react';

import { rateLimitWait } from '@/shared/api';
import { ErrorState, PageShell, StatusAnnouncer } from '@/shared/ui';

import { BILLING_COPY as COPY } from '../config';
import { planCardView } from '../lib';
import { type UpgradeNotice, useBillingPage } from '../model';
import { BillingSkeleton } from './billing-skeleton';
import { ComparePlans } from './compare-plans';
import { PlanCard } from './plan-card';

const UPGRADE_ANNOUNCEMENTS: Record<NonNullable<UpgradeNotice>, string> = {
	upgrading: COPY.upgrading,
	slow: COPY.upgradeSlow,
};

function BillingContent(): JSX.Element {
	const { billing, isLoading, error, refetch, upgradeNotice, startUpgrading } =
		useBillingPage();

	const errorState = error ? (
		<ErrorState
			message={error.message}
			requestId={error.requestId}
			retryAfterSeconds={rateLimitWait(error)}
			onRetry={refetch}
		/>
	) : null;

	return (
		<>
			<StatusAnnouncer
				message={upgradeNotice ? UPGRADE_ANNOUNCEMENTS[upgradeNotice] : ''}
			/>
			{billing === undefined ? (
				isLoading || errorState === null ? (
					<BillingSkeleton />
				) : (
					errorState
				)
			) : (
				<>
					{errorState}
					<PlanCard
						billing={billing}
						upgradeNotice={upgradeNotice}
						onAlreadySubscribed={startUpgrading}
					/>
					{planCardView(billing).canUpgrade ? (
						<ComparePlans billing={billing} />
					) : null}
				</>
			)}
		</>
	);
}

export function BillingPage(): JSX.Element {
	return (
		<PageShell title={COPY.title} description={COPY.description}>
			<BillingContent />
		</PageShell>
	);
}

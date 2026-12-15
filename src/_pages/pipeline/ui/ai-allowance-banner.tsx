'use client';

import type { JSX } from 'react';

import { PRO_OFFER, useGetBilling } from '@/entities/billing';

import { ROUTING_PATH } from '@/shared/config';
import { Notice, TextLink } from '@/shared/ui';

import { aiUpgradeOffer, PIPELINE_PAGE_COPY as COPY } from '../config';

export function AiAllowanceBanner(): JSX.Element | null {
	const { billing } = useGetBilling();

	if (billing === undefined || billing.plan !== 'FREE') return null;
	if (billing.usage.aiProducts < billing.limits.aiProductsPerMonth) return null;

	return (
		<Notice>
			{COPY.aiAllowanceUsed}
			{/* With billing off nothing can upgrade, so the offer would lead nowhere. */}
			{billing.billingEnabled ? (
				<>
					{' '}
					<TextLink href={ROUTING_PATH.SETTINGS.BILLING}>
						{aiUpgradeOffer(PRO_OFFER.limits.aiProductsPerMonth)}
					</TextLink>
					.
				</>
			) : null}
		</Notice>
	);
}

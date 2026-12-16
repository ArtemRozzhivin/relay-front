import type { JSX } from 'react';

import { type Billing, PLAN_NAMES, PRO_OFFER } from '@/entities/billing';

import { ROUTING_PATH } from '@/shared/config';
import { Text, TextLink } from '@/shared/ui';

import { storeUsageLine, upgradeForProducts } from '../config';

export function StoreUsage({ billing }: { billing: Billing }): JSX.Element {
	const { plan, billingEnabled, usage, limits } = billing;

	return (
		<Text variant="secondary">
			{storeUsageLine(usage.products, limits.products)}
			{/* With billing off nothing can upgrade, so the offer would lead nowhere. */}
			{plan === 'FREE' && billingEnabled ? (
				<>
					{' '}
					<TextLink href={ROUTING_PATH.SETTINGS.BILLING}>
						{upgradeForProducts(PLAN_NAMES.PRO, PRO_OFFER.limits.products)}
					</TextLink>
					.
				</>
			) : null}
		</Text>
	);
}

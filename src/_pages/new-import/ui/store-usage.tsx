import type { JSX } from 'react';

import { type Billing, PLAN_NAMES, PRO_OFFER } from '@/entities/billing';

import { ROUTING_PATH } from '@/shared/config';
import { Progress, Text, TextLink } from '@/shared/ui';

import { storeUsageLine, upgradeForProducts } from '../config';

export function StoreUsage({ billing }: { billing: Billing }): JSX.Element {
	const { plan, billingEnabled, usage, limits } = billing;

	return (
		<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
			<Text size="xs" variant="secondary">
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
			{/* Hidden: the line beside it says the same in words. */}
			<Progress
				aria-hidden
				value={usage.products}
				max={limits.products}
				tone={usage.products > limits.products ? 'failed' : 'primary'}
				className="w-24"
			/>
		</div>
	);
}

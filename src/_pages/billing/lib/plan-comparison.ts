import { type Billing, PRO_OFFER } from '@/entities/billing';

import { BILLING_COPY as COPY } from '../config';
import type { UsageMeterView } from './usage-meters';

export type PlanComparisonRow = {
	key: UsageMeterView['key'];
	label: string;
	current: number;
	pro: number;
};

// GET /billing reports only the account's own limits: Pro's come from the dashboard's copy of the offer.
export function planComparison({ limits }: Billing): PlanComparisonRow[] {
	return [
		{
			key: 'ai-products',
			label: COPY.aiProductsPerMonth,
			current: limits.aiProductsPerMonth,
			pro: PRO_OFFER.limits.aiProductsPerMonth,
		},
		{
			key: 'products',
			label: COPY.products,
			current: limits.products,
			pro: PRO_OFFER.limits.products,
		},
		{
			key: 'api-keys',
			label: COPY.apiKeys,
			current: limits.apiKeys,
			pro: PRO_OFFER.limits.apiKeys,
		},
	];
}

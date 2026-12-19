import { type Billing, PRO_OFFER } from '@/entities/billing';

import { BILLING_COPY as COPY } from '../config';

export type PlanComparisonRow = {
	key: 'ai-products' | 'products' | 'api-keys';
	label: string;
	current: number;
	pro: number;
};

// GET /billing reports only the account's own limits: Pro's come from the dashboard's copy of the offer.
export function planComparison({ limits }: Billing): PlanComparisonRow[] {
	return [
		{
			key: 'ai-products',
			label: COPY.compareRows.aiProducts,
			current: limits.aiProductsPerMonth,
			pro: PRO_OFFER.limits.aiProductsPerMonth,
		},
		{
			key: 'products',
			label: COPY.compareRows.products,
			current: limits.products,
			pro: PRO_OFFER.limits.products,
		},
		{
			key: 'api-keys',
			label: COPY.compareRows.apiKeys,
			current: limits.apiKeys,
			pro: PRO_OFFER.limits.apiKeys,
		},
	];
}

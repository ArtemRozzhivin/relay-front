import { type Billing, PRO_OFFER } from '@/entities/billing';

import {
	BILLING_COPY as COPY,
	resetsOn,
	UPGRADE_HINT_FROM,
	UPGRADE_HINTS,
} from '../config';

export const USAGE_METER_KEYS = [
	'ai-products',
	'products',
	'api-keys',
] as const;

export type UsageMeterView = {
	key: (typeof USAGE_METER_KEYS)[number];
	label: string;
	used: number;
	limit: number;
	resetsOn: string | null;
	upgradeHint: string | null;
};

function isNearLimit(used: number, limit: number): boolean {
	return limit > 0 && used / limit >= UPGRADE_HINT_FROM;
}

export function usageMeters({
	plan,
	limits,
	usage,
}: Billing): UsageMeterView[] {
	const hintFor = (used: number, limit: number, hint: string): string | null =>
		plan === 'FREE' && isNearLimit(used, limit) ? hint : null;

	return [
		{
			key: 'ai-products',
			label: COPY.aiProducts,
			used: usage.aiProducts,
			limit: limits.aiProductsPerMonth,
			resetsOn: resetsOn(usage.aiResetsAt),
			upgradeHint: hintFor(
				usage.aiProducts,
				limits.aiProductsPerMonth,
				UPGRADE_HINTS.aiProducts(PRO_OFFER.limits.aiProductsPerMonth),
			),
		},
		{
			key: 'products',
			label: COPY.products,
			used: usage.products,
			limit: limits.products,
			resetsOn: null,
			upgradeHint: hintFor(
				usage.products,
				limits.products,
				UPGRADE_HINTS.products(PRO_OFFER.limits.products),
			),
		},
		{
			key: 'api-keys',
			label: COPY.apiKeys,
			used: usage.apiKeys,
			limit: limits.apiKeys,
			resetsOn: null,
			upgradeHint: hintFor(
				usage.apiKeys,
				limits.apiKeys,
				UPGRADE_HINTS.apiKeys(PRO_OFFER.limits.apiKeys),
			),
		},
	];
}

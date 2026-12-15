'use client';

import { countActiveKeys, useGetApiKeys } from '@/entities/api-key';
import { type Plan, useGetBilling } from '@/entities/billing';

export type KeyAllowance =
	| { kind: 'loading' }
	| { kind: 'open' }
	| { kind: 'full'; plan: Plan; limit: number; canUpgrade: boolean };

const LOADING: KeyAllowance = { kind: 'loading' };
const OPEN: KeyAllowance = { kind: 'open' };

export function useKeyAllowance(createdKeyId: string | null): KeyAllowance {
	const { apiKeys } = useGetApiKeys();
	const { billing, isLoading: isBillingLoading } = useGetBilling();

	if (apiKeys === undefined || isBillingLoading) return LOADING;
	// Without the plan, the API is the authority: its 429 says why a create is refused.
	if (billing === undefined) return OPEN;

	// The list and the plan's usage refetch apart after a create or a revoke: trust the higher count.
	const awaitingCreatedKey =
		createdKeyId !== null && !apiKeys.some(({ id }) => id === createdKeyId);
	const used = Math.max(
		billing.usage.apiKeys,
		countActiveKeys(apiKeys) + (awaitingCreatedKey ? 1 : 0),
	);

	if (used < billing.limits.apiKeys) return OPEN;
	return {
		kind: 'full',
		plan: billing.plan,
		limit: billing.limits.apiKeys,
		canUpgrade: billing.plan === 'FREE' && billing.billingEnabled,
	};
}

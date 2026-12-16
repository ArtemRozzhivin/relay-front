import type { BillingLimits, Plan } from '../model/billing';

export const PLAN_NAMES: Record<Plan, string> = { FREE: 'Free', PRO: 'Pro' };

// GET /billing gives only the account's own plan: these name what an upgrade offers.
export const PRO_OFFER: { price: string; limits: BillingLimits } = {
	price: '$19/month',
	limits: { aiProductsPerMonth: 5000, products: 5000, apiKeys: 5 },
};

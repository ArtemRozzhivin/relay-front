export const PLANS = ['FREE', 'PRO'] as const;

export type Plan = (typeof PLANS)[number];

export type BillingSubscription = {
	status: string;
	currentPeriodEnd: string | null;
	cancelAtPeriodEnd: boolean;
};

export type BillingLimits = {
	aiProductsPerMonth: number;
	products: number;
	apiKeys: number;
};

export type BillingUsage = {
	aiProducts: number;
	aiResetsAt: string;
	products: number;
	apiKeys: number;
};

export type Billing = {
	plan: Plan;
	billingEnabled: boolean;
	subscription: BillingSubscription | null;
	limits: BillingLimits;
	usage: BillingUsage;
};

export type StripeLink = { url: string };

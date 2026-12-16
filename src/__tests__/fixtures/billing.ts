import type {
	Billing,
	BillingSubscription,
	StripeLink,
} from '@/entities/billing';

export const FREE_LIMITS: Billing['limits'] = {
	aiProductsPerMonth: 100,
	products: 500,
	apiKeys: 1,
};

export const PRO_LIMITS: Billing['limits'] = {
	aiProductsPerMonth: 5000,
	products: 5000,
	apiKeys: 5,
};

export const BILLING_TIMES = {
	aiResetsAt: '2027-01-01T00:00:00.000Z',
	periodEnd: '2027-01-14T10:30:00.000Z',
} as const;

export function subscription(
	fixture: Partial<BillingSubscription> = {},
): BillingSubscription {
	return {
		status: 'active',
		currentPeriodEnd: BILLING_TIMES.periodEnd,
		cancelAtPeriodEnd: false,
		...fixture,
	};
}

export function billing(fixture: Partial<Billing> = {}): Billing {
	return {
		plan: 'FREE',
		billingEnabled: true,
		subscription: null,
		limits: FREE_LIMITS,
		usage: {
			aiProducts: 12,
			aiResetsAt: BILLING_TIMES.aiResetsAt,
			products: 312,
			apiKeys: 1,
		},
		...fixture,
	};
}

export const BILLING_STATES = {
	off: billing({ billingEnabled: false }),
	freeNeverSubscribed: billing(),
	proRenewing: billing({
		plan: 'PRO',
		limits: PRO_LIMITS,
		subscription: subscription(),
	}),
	proCancelled: billing({
		plan: 'PRO',
		limits: PRO_LIMITS,
		subscription: subscription({ cancelAtPeriodEnd: true }),
	}),
	proPastDue: billing({
		plan: 'PRO',
		limits: PRO_LIMITS,
		subscription: subscription({ status: 'past_due' }),
	}),
	freeAfterPro: billing({
		subscription: subscription({ status: 'canceled', cancelAtPeriodEnd: true }),
	}),
} as const satisfies Record<string, Billing>;

export function stripeLink(fixture: Partial<StripeLink> = {}): StripeLink {
	return {
		url: 'https://checkout.stripe.com/c/pay/cs_test_a1b2c3',
		...fixture,
	};
}

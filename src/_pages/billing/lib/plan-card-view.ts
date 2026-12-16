import type { Billing, BillingSubscription } from '@/entities/billing';

import { BILLING_COPY as COPY, planTitle, proUntil, renewsOn } from '../config';

export type PlanCardView = {
	title: string;
	dateLine: string | null;
	warning: string | null;
	isBillingOff: boolean;
	canUpgrade: boolean;
	canManage: boolean;
};

function proDateLine(subscription: BillingSubscription | null): string | null {
	const end = subscription?.currentPeriodEnd ?? null;
	if (end === null) return null;
	return subscription?.cancelAtPeriodEnd ? proUntil(end) : renewsOn(end);
}

export function planCardView({
	plan,
	billingEnabled,
	subscription,
}: Billing): PlanCardView {
	const view: PlanCardView = {
		title: planTitle(plan),
		dateLine: null,
		warning: null,
		isBillingOff: !billingEnabled,
		canUpgrade: billingEnabled && plan === 'FREE',
		canManage: billingEnabled && subscription !== null,
	};

	if (!billingEnabled || plan === 'FREE') return view;
	if (subscription?.status === 'past_due') {
		return { ...view, warning: COPY.pastDue };
	}
	return { ...view, dateLine: proDateLine(subscription) };
}

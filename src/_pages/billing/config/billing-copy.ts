import { type Plan, PLAN_NAMES, PRO_OFFER } from '@/entities/billing';

import {
	API_ERROR_CODES,
	PAGE_TITLES,
	resolveErrorCopy,
} from '@/shared/config';
import { formatCount, formatUtcDate } from '@/shared/lib';

export const BILLING_COPY = {
	title: PAGE_TITLES.SETTINGS.BILLING,
	description: 'Your plan, what it allows, and how much of it you use.',
	loading: 'Loading billing…',
	billingOff: resolveErrorCopy(API_ERROR_CODES.BILLING_DISABLED),
	pastDue: 'Your last payment failed; Stripe is retrying.',
	upgrading: 'Checking your upgrade…',
	upgradeSlow: 'Your upgrade is taking longer than usual; refresh in a minute.',
	upgraded: `You're on ${PLAN_NAMES.PRO} now.`,
	noCharge: 'No charge was made.',
	testMode: 'Test mode',
	testModeNote:
		'No real money moves: pay with the card 4242 4242 4242 4242, any future date and any CVC.',
	manageNote:
		"Change your card, see invoices or cancel on Stripe's billing page.",
	usage: 'Usage',
	aiProducts: 'AI products this month',
	products: 'Products in the store',
	apiKeys: 'Active API keys',
	overLimit: "Over the plan's limit",
	compare: 'Compare plans',
	compareDescription: `What upgrading to ${PLAN_NAMES.PRO} changes.`,
	compareLimit: 'Limit',
	yourPlan: 'Your plan',
	compareRows: {
		aiProducts: 'AI products a month',
		products: 'Products in the store',
		apiKeys: 'Active API keys',
	},
	proPrice: PRO_OFFER.price,
} as const;

export const planTitle = (plan: Plan): string => `${PLAN_NAMES[plan]} plan`;

export const renewsOn = (iso: string): string =>
	`Renews on ${formatUtcDate(iso)}`;

export const proUntil = (iso: string): string =>
	`${PLAN_NAMES.PRO} until ${formatUtcDate(iso)}, then ${PLAN_NAMES.FREE}`;

export const resetsOn = (iso: string): string =>
	`Resets on ${formatUtcDate(iso)}`;

export const usageAmount = (used: number, limit: number): string =>
	`${formatCount(used)} of ${formatCount(limit)}`;

const upgradeFor = (offer: string): string =>
	`Upgrade to ${PLAN_NAMES.PRO} for ${offer}.`;

export const UPGRADE_HINTS = {
	aiProducts: (perMonth: number): string =>
		upgradeFor(`${formatCount(perMonth)} a month`),
	products: (products: number): string =>
		upgradeFor(`${formatCount(products)} products`),
	apiKeys: (apiKeys: number): string =>
		upgradeFor(`${formatCount(apiKeys)} API keys`),
} as const;

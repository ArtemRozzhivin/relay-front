export type StripeReturn =
	'checkout-success' | 'checkout-cancelled' | 'portal-closed';

type StripeReturnQuery = {
	checkout: string | null;
	portal: string | null;
};

export function stripeReturnFrom({
	checkout,
	portal,
}: StripeReturnQuery): StripeReturn | null {
	if (checkout === 'success') return 'checkout-success';
	if (checkout === 'cancelled') return 'checkout-cancelled';
	if (portal === 'closed') return 'portal-closed';
	return null;
}

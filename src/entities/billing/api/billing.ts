import { api, getRelayError } from '@/shared/api';
import { API_ERROR_CODES, API_ROUTES, HTTP_METHODS } from '@/shared/config';

import type { Billing, StripeLink } from '../model/billing';
import type { GetBillingResponse } from '../model/get-billing';
import type { StripeLinkResponse } from '../model/stripe-link';

// These refusals mean GET /billing is out of date: billing was turned off, or Stripe lost the customer.
const STALE_BILLING_CODES: readonly string[] = [
	API_ERROR_CODES.BILLING_DISABLED,
	API_ERROR_CODES.NO_SUBSCRIPTION,
];

const refusedAsStale = (error: unknown): boolean =>
	error !== undefined &&
	STALE_BILLING_CODES.includes(getRelayError(error).code);

export const billingApi = api.injectEndpoints({
	endpoints: (build) => ({
		getBilling: build.query<Billing, void>({
			query: () => ({
				url: API_ROUTES.BILLING.GET,
				method: HTTP_METHODS.GET,
			}),
			transformResponse: (response: GetBillingResponse) => response.data,
			providesTags: ['Billing'],
		}),
		startCheckout: build.mutation<StripeLink, void>({
			query: () => ({
				url: API_ROUTES.BILLING.CHECKOUT,
				method: HTTP_METHODS.POST,
			}),
			transformResponse: (response: StripeLinkResponse) => response.data,
			invalidatesTags: (_result, error) =>
				refusedAsStale(error) ? ['Billing'] : [],
		}),
		openPortal: build.mutation<StripeLink, void>({
			query: () => ({
				url: API_ROUTES.BILLING.PORTAL,
				method: HTTP_METHODS.POST,
			}),
			transformResponse: (response: StripeLinkResponse) => response.data,
			invalidatesTags: (_result, error) =>
				refusedAsStale(error) ? ['Billing'] : [],
		}),
		// plop:endpoint
	}),
});

export const { useGetBillingQuery } = billingApi;
export const { useStartCheckoutMutation } = billingApi;
export const { useOpenPortalMutation } = billingApi;
// plop:hook

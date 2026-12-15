'use client';

import { useEffect, useState } from 'react';
import { parseAsString, useQueryStates } from 'nuqs';

import { type StripeReturn, stripeReturnFrom } from '../lib';

// Raw strings, not literals: an unknown value must still be seen, to be removed.
const STRIPE_RETURN_QUERY = {
	checkout: parseAsString,
	portal: parseAsString,
};

export function useStripeReturn(): StripeReturn | null {
	const [query, setQuery] = useQueryStates(STRIPE_RETURN_QUERY, {
		history: 'replace',
	});
	const [stripeReturn] = useState(() => stripeReturnFrom(query));
	const hasQuery = query.checkout !== null || query.portal !== null;

	useEffect(() => {
		if (hasQuery) void setQuery(null);
	}, [hasQuery, setQuery]);

	return stripeReturn;
}

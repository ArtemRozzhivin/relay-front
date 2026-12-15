'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { UNKNOWN_ERROR_MESSAGE } from '@/shared/config';
import { useSingleFlight } from '@/shared/lib/hooks';
import type { RelayError, Result } from '@/shared/types';
import { toast } from '@/shared/ui';

import { isHttpsUrl } from '../lib/is-https-url';
import type { StripeLink } from './billing';

interface UseStripeRedirectReturn {
	goToStripe: (
		askForLink: () => Promise<Result<StripeLink>>,
	) => Promise<RelayError | null>;
	isBusy: boolean;
}

/**
 * Asks for a Stripe link and sends the browser there, one request at a time. `isBusy` holds from
 * the press until the answer, and after a link until the browser leaves or a back/forward cache
 * restore. `goToStripe` resolves the API's refusal, for a caller that handles its code, else
 * `null`: also for an ignored press and a link that isn't `https:`, which toasts.
 */
export function useStripeRedirect(): UseStripeRedirectReturn {
	const { pending, run, isMounted } = useSingleFlight<'link'>();
	// A press landing before the re-render that shows isLeaving must already be ignored.
	const leaving = useRef(false);
	const [isLeaving, setIsLeaving] = useState(false);

	useEffect(() => {
		const enableIfRestored = (event: PageTransitionEvent): void => {
			if (!event.persisted) return;
			leaving.current = false;
			setIsLeaving(false);
		};
		window.addEventListener('pageshow', enableIfRestored);
		return () => window.removeEventListener('pageshow', enableIfRestored);
	}, []);

	const goToStripe = useCallback(
		async (
			askForLink: () => Promise<Result<StripeLink>>,
		): Promise<RelayError | null> => {
			if (leaving.current) return null;
			const refusal = await run(
				'link',
				async (): Promise<RelayError | null> => {
					const result = await askForLink();
					if (!result.ok) return result.error;
					// Left for another page meanwhile: Stripe would open over wherever the user is now.
					if (!isMounted()) return null;
					// A javascript: link would run in this origin, where the session lives.
					if (!isHttpsUrl(result.data.url)) {
						toast.error(UNKNOWN_ERROR_MESSAGE);
						return null;
					}
					leaving.current = true;
					setIsLeaving(true);
					window.location.assign(result.data.url);
					return null;
				},
			);
			return refusal ?? null;
		},
		[run, isMounted],
	);

	return { goToStripe, isBusy: pending !== null || isLeaving };
}

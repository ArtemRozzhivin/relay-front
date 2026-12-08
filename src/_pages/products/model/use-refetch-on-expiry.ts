'use client';

import { useCallback, useEffect, useRef } from 'react';

import { IMAGE_EXPIRY_REFETCH_GAP_MS } from '../config';
import {
	createExpiryRefetchThrottle,
	type ExpiryRefetchThrottle,
} from '../lib';

// Signed links of one fetch expire together, so dozens of thumbnails report at once.
export function useRefetchOnExpiry(refetch: () => Promise<void>): () => void {
	const latestRefetch = useRef(refetch);
	const throttle = useRef<ExpiryRefetchThrottle | null>(null);

	useEffect(() => {
		latestRefetch.current = refetch;
	}, [refetch]);

	useEffect(() => {
		const created = createExpiryRefetchThrottle(
			() => latestRefetch.current(),
			IMAGE_EXPIRY_REFETCH_GAP_MS,
		);
		throttle.current = created;
		return () => {
			created.cancel();
			throttle.current = null;
		};
	}, []);

	return useCallback(() => {
		throttle.current?.request();
	}, []);
}

'use client';

import { useSelector } from 'react-redux';

import { useNow } from '@/shared/lib/hooks';

import { selectProductLinksReceivedAt } from './select-product-links-received-at';

// relay-api signs image links for an hour; the last 5 minutes leave time to click one.
const LINKS_FRESH_FOR_MS = 55 * 60_000;
const CLOCK_TICK_MS = 60_000;

type ProductCacheState = Parameters<typeof selectProductLinksReceivedAt>[0];

export function useProductLinksFresh(productId: string, link: string): boolean {
	const receivedAt = useSelector((state: ProductCacheState) =>
		selectProductLinksReceivedAt(state, productId, link),
	);
	const now = useNow(CLOCK_TICK_MS);

	return receivedAt !== null && now - receivedAt < LINKS_FRESH_FOR_MS;
}

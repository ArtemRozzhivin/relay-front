'use client';

import { useCallback, useState } from 'react';

import type { Product } from '@/entities/product';

type OpenProduct = {
	opened: Product | null;
	open: (productId: string) => void;
	close: () => void;
};

export function useOpenProduct(products: readonly Product[]): OpenProduct {
	const [openId, setOpenId] = useState<string | null>(null);
	const [lastSeen, setLastSeen] = useState<Product | null>(null);

	const found =
		openId === null
			? undefined
			: products.find((product) => product.id === openId);
	if (found !== undefined && found !== lastSeen) setLastSeen(found);

	// A refetch can push the open product onto a page that isn't loaded: it stays as last seen.
	const opened = found ?? (lastSeen?.id === openId ? lastSeen : null);
	const close = useCallback(() => setOpenId(null), []);

	return { opened, open: setOpenId, close };
}

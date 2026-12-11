import { formatMoney } from '@/shared/lib';

import type { Product } from '../model/product';

export function formatPrice(
	product: Pick<Product, 'priceCents' | 'currency'>,
): string {
	// `priceCents` is the price × 100 for every currency, JPY included.
	return formatMoney(product.priceCents / 100, product.currency);
}

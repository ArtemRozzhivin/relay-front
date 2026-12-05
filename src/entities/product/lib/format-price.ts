import { formatMoney } from '@/shared/lib';

import type { Product } from '../model/product';

export type FormatPriceOptions = {
	/** BCP 47 locale; `formatMoney`'s fixed `en-US` by default. */
	locale?: string;
};

/**
 * A product's price for people (PROD-03, X-FMT-01): `priceCents / 100` through
 * `Intl.NumberFormat` in currency style, so the currency decides the decimals:
 * `$19.99`, `¥1,999`. The division holds for every currency, JPY included: the
 * import stores the CSV's price × 100 whatever the currency.
 *
 * @param product - Its `priceCents` and `currency`.
 * @param options - `locale`.
 * @returns The formatted price. A currency code `Intl` refuses gives the
 *   number and the code as they are, never a throw (`formatMoney`).
 */
export function formatPrice(
	product: Pick<Product, 'priceCents' | 'currency'>,
	options: FormatPriceOptions = {},
): string {
	return formatMoney(product.priceCents / 100, product.currency, options);
}

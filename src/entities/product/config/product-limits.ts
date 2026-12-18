import type { ProductSeo } from '../model/product';

export const PRODUCT_SEARCH_MAX_LENGTH = 100;

export const PRODUCT_PRICE_MAX_CENTS = 999_999_999;

export const PRODUCT_SEO_MAX_LENGTH = {
	title: 60,
	description: 160,
} as const satisfies Record<keyof ProductSeo, number>;

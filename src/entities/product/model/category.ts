export const PRODUCT_CATEGORIES = [
	'apparel',
	'footwear',
	'accessories',
	'beauty',
	'home',
	'kitchen',
	'electronics',
	'toys',
	'sports',
	'books',
	'food',
	'other',
] as const;

export type Category = (typeof PRODUCT_CATEGORIES)[number];

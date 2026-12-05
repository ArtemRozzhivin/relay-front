/**
 * The 12 categories AI enrichment may give a product, in the API's own order
 * (`docs/relay/api.md` §6; `relay-api/prisma/schema.prisma:213-229`). A
 * product has one only while its enrichment is `READY`; the API never stores
 * a value outside this list, whatever the model answers
 * (`relay-api/prisma/schema.prisma:258-259`).
 */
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

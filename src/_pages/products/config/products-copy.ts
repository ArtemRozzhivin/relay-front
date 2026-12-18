import { API_MAX_PAGE_LIMIT } from '@/shared/config';
import { type CountNoun, formatCount, nounFor } from '@/shared/lib';

// The largest page: a refetch costs one request per loaded page against the route's 300 a minute.
export const PRODUCTS_PAGE_SIZE = API_MAX_PAGE_LIMIT;

// About the pause between two keys of one word: a word typed at speed asks the list once.
export const PRODUCTS_SEARCH_DELAY_MS = 300;

// Links last an hour, so one that fails again within a minute is broken; the gap caps the refetch loop it causes.
export const IMAGE_EXPIRY_REFETCH_GAP_MS = 60_000;

const PRODUCT_NOUN: CountNoun = { one: 'product', other: 'products' };

export const productsTotal = (total: number): string =>
	`${formatCount(total)} ${nounFor(total, PRODUCT_NOUN)}`;

export const searchMatches = (matches: number): string =>
	matches === 0
		? 'None match'
		: `${formatCount(matches)} ${matches === 1 ? 'matches' : 'match'}`;

export const noMatchingProducts = (search: string): string =>
	`No product matches “${search}”`;

export const PRODUCTS_TABLE_COLUMNS = [
	'Image',
	'SKU',
	'Name',
	'Price',
	'Category and tags',
	'Image status',
] as const;

export const PRODUCTS_COPY = {
	title: 'Products',
	tableLabel: 'Products',
	loading: 'Loading products…',
	searchLabel: 'Search by SKU or name',
	noMatchingProductsDescription:
		'The search looks at SKUs and names, not categories or tags.',
	clearSearch: 'Clear search',
	noProducts: 'No products yet',
	noProductsDescription:
		'Products show up here, by SKU, once an import saves them.',
	importFirstCsv: 'Import your first CSV',
	failedExplainer:
		'A failed image or category is tried again only by the next import, or retried batch, that includes the product: nothing retries it on its own. Importing the same catalogue again skips the products already done but sends the failed ones through again, and when Relay uses a paid AI model, their enrichment is paid for again.',
	pendingExplainer:
		'“Not processed” and “Not enriched yet” can also mean out of date: when an import changes a product’s name, description or image link, the product waits for the next import to process it again.',
	details: {
		sku: 'SKU',
		price: 'Price',
		category: 'Category and tags',
		image: 'Image',
		description: 'Description',
		noDescription: 'No description.',
		openLarge: 'Open the large image',
		newTab: ' (opens in a new tab)',
	},
} as const;

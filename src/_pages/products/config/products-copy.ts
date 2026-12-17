import { API_MAX_PAGE_LIMIT } from '@/shared/config';
import { formatCount } from '@/shared/lib';

// The largest page: a refetch costs one request per loaded page against the route's 300 a minute.
export const PRODUCTS_PAGE_SIZE = API_MAX_PAGE_LIMIT;

// Links last an hour, so one that fails again within a minute is broken; the gap caps the refetch loop it causes.
export const IMAGE_EXPIRY_REFETCH_GAP_MS = 60_000;

const loadedProducts = (count: number): string =>
	`${formatCount(count)} loaded ${count === 1 ? 'product' : 'products'}`;

export const filterLabel = (loaded: number): string =>
	`Filter the ${loadedProducts(loaded)}`;

export const filterMatches = (shown: number, loaded: number): string =>
	`${formatCount(shown)} of the ${loadedProducts(loaded)} ${shown === 1 ? 'matches' : 'match'}.`;

export const noMatchingProducts = (query: string): string =>
	`No loaded product matches “${query}”`;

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
	filterPlaceholder: 'SKU, name, category or tag',
	filterNote:
		'Only the products loaded on this page are filtered. Load more to filter further.',
	noMatchingProductsDescription:
		'Only the loaded products are filtered. Load more, or clear the filter.',
	clearFilter: 'Clear filter',
	noProducts: 'No products yet',
	noProductsDescription:
		'Products show up here, by SKU, once an import saves them.',
	importFirstCsv: 'Import your first CSV',
	failedExplainer:
		'A failed image or category is tried again only by the next import, or retried batch, that includes the product: nothing retries it on its own. Importing the same catalogue again skips the products already done but sends the failed ones through again, and when Relay uses a paid AI model, their enrichment is paid for again.',
	pendingExplainer:
		'“Not processed” and “Not enriched yet” can also mean out of date: when an import changes a product’s name, description or image link, the product waits for the next import to process it again.',
	pendingPhotoExplainer:
		'The AI reads a product’s photo as well as its text, so an import enriches a product with an image only once its image is made, and a product whose photo is made or replaced reads “Not enriched yet” until it is enriched again.',
	aiDescriptionMarker: 'AI description',
	details: {
		sku: 'SKU',
		price: 'Price',
		category: 'Category and tags',
		image: 'Image',
		description: 'Description',
		noDescription: 'No description.',
		generatedDescription: 'Written by AI · not saved to your store',
		copyDescription: 'Copy description',
		attributes: 'Attributes',
		noAttributes: 'No attributes in the text or photo',
		attributeLabels: {
			brand: 'Brand',
			color: 'Color',
			material: 'Material',
			size: 'Size',
			gender: 'For',
			ageGroup: 'Age',
		},
		searchListing: 'Search listing',
		copySearchTitle: 'Copy search title',
		copySearchDescription: 'Copy search description',
		openLarge: 'Open the large image',
		newTab: ' (opens in a new tab)',
	},
} as const;

export const searchListingLength = (length: number, max: number): string =>
	`${length} / ${max}`;

export const searchListingLengthSpoken = (
	length: number,
	max: number,
): string => `${length} of ${max} characters`;

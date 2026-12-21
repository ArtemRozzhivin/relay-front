import {
	ENRICHMENT_STATE_LABELS,
	PRODUCT_FIELD_LABELS,
	PRODUCT_PRICE_MAX_CENTS,
	type ProductEnrichmentStatus,
} from '@/entities/product';

import { API_MAX_PAGE_LIMIT } from '@/shared/config';
import { type CountNoun, formatCount, nounFor } from '@/shared/lib';
import type { TableColumn } from '@/shared/ui';

// The largest page: a refetch costs one request per loaded page against the route's 300 a minute.
export const PRODUCTS_PAGE_SIZE = API_MAX_PAGE_LIMIT;

// About the pause between two keys of one word: a word typed at speed asks the list once.
export const PRODUCTS_SEARCH_DELAY_MS = 300;

export const PRODUCTS_PRICE_DELAY_MS = PRODUCTS_SEARCH_DELAY_MS;

// Links last an hour, so one that fails again within a minute is broken; the gap caps the refetch loop it causes.
export const IMAGE_EXPIRY_REFETCH_GAP_MS = 60_000;

const PRODUCT_NOUN: CountNoun = { one: 'product', other: 'products' };

export const productsTotal = (total: number): string =>
	`${formatCount(total)} ${nounFor(total, PRODUCT_NOUN)}`;

export const selectProduct = (sku: string): string => `Select ${sku}`;

export const selectedCount = (count: number): string =>
	`${formatCount(count)} selected`;

export const selectedAnnouncement = (count: number): string =>
	`${productsTotal(count)} selected`;

export const searchMatches = (matches: number): string =>
	matches === 0
		? 'None match'
		: `${formatCount(matches)} ${matches === 1 ? 'matches' : 'match'}`;

export const exportedFile = (fileName: string): string =>
	`Exported ${fileName}.`;

export const noMatchingProducts = (search: string): string =>
	`No product matches “${search}”`;

export const noMatchingFilteredProducts = (search: string): string =>
	`No product matches “${search}” with these filters`;

export const priceFormat = (label: string): string =>
	`“${label}” needs an amount with at most two decimals, like 49.99.`;

export const priceNegative = (label: string): string =>
	`“${label}” can’t be below 0.`;

export const priceTooHigh = (label: string): string =>
	`“${label}” can’t be above ${formatCount(PRODUCT_PRICE_MAX_CENTS / 100)}.`;

export const ENRICHMENT_FILTER_LABELS: Record<ProductEnrichmentStatus, string> =
	{
		PENDING: ENRICHMENT_STATE_LABELS.pending,
		READY: 'Enriched',
		FAILED: ENRICHMENT_STATE_LABELS.failed,
	};

export const PRODUCTS_TABLE_COLUMNS: readonly TableColumn[] = [
	'Product',
	{ label: PRODUCT_FIELD_LABELS.price, align: 'right' },
	'AI enrichment',
	PRODUCT_FIELD_LABELS.image,
];

export const PRODUCTS_COPY = {
	title: 'Products',
	description:
		'Your catalogue by SKU, with the category, tags and image each product has so far.',
	newImport: 'New import',
	exportCsv: 'Export CSV',
	exporting: 'Exporting…',
	nothingToExport: 'No products to export.',
	exportStopped:
		'The export stopped before its end, so no file was saved. Try again.',
	tableLabel: 'Products',
	loading: 'Loading products…',
	searchLabel: 'Search by SKU or name',
	noMatchingProductsDescription:
		'The search looks at SKUs and names, not categories or tags.',
	clearSearch: 'Clear search',
	filters: 'Filters',
	// After the visible count, so the button's name starts with what it shows: "Filters 2 set".
	filtersSetSuffix: 'set',
	enrichment: 'AI enrichment',
	anyEnrichment: 'Any',
	category: 'Category',
	anyCategory: 'Any',
	price: 'Price',
	priceMin: 'Min price',
	priceMax: 'Max price',
	priceMinPlaceholder: 'Min',
	priceMaxPlaceholder: 'Max',
	priceInverted: '“Min price” can’t be above “Max price”.',
	noMatchingFilters: 'No products match these filters',
	noMatchingFiltersDescription:
		'Try another price, AI enrichment or category, or clear the filters.',
	noMatchingFilteredDescription:
		'Try another search or other filters, or clear them both.',
	clearFilters: 'Clear filters',
	clearSearchAndFilters: 'Clear search and filters',
	noProducts: 'No products yet',
	noProductsDescription:
		'Import your catalogue as a CSV, and each product shows up here with its image, category and tags.',
	importFirstCsv: 'Import your first CSV',
	failedExplainer:
		'A failed image or enrichment is tried again only by the next import, or retried batch, that includes the product: nothing retries it on its own. Importing the same catalogue again skips the products already done but sends the failed ones through again, and when Relay uses a paid AI model, their enrichment is paid for again.',
	pendingExplainer:
		'“Not processed” and “Not enriched yet” can also mean out of date: when an import changes a product’s name, description or image link, the product waits for the next import to process it again.',
	pendingPhotoExplainer:
		'An import enriches a product with an image link only after trying its image: from its photo once it’s made, or from its text if the image failed.',
	generatedDescriptionMarker: 'AI description',
	selectAll: 'Select all products shown',
	selection: 'Selected products',
	clearSelection: 'Clear selection',
	details: {
		sku: PRODUCT_FIELD_LABELS.sku,
		price: PRODUCT_FIELD_LABELS.price,
		enrichment: 'AI enrichment',
		image: PRODUCT_FIELD_LABELS.image,
		description: PRODUCT_FIELD_LABELS.description,
		noDescription: 'No description.',
		generatedDescriptionNote: 'Written by AI, not saved to your store',
		copyDescription: 'Copy description',
		attributes: 'Attributes',
		noAttributes: 'No attributes in the text or photo',
		attributeLabels: {
			brand: 'Brand',
			color: 'Color',
			material: 'Material',
			size: 'Size',
			gender: 'Gender',
			ageGroup: 'Age group',
		},
		seoListing: 'Search listing',
		copySeoTitle: 'Copy search title',
		copySeoDescription: 'Copy search description',
		openLarge: 'Open the large image',
		newTab: ' (opens in a new tab)',
	},
} as const;

export const seoListingLength = (length: number, max: number): string =>
	`${length} / ${max}`;

export const seoListingLengthSpoken = (length: number, max: number): string =>
	`${length} of ${max} characters`;

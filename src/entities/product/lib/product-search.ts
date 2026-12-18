import { PRODUCT_SEARCH_MAX_LENGTH } from '../config/product-limits';

// Relay trims q and refuses one that is then empty or too long, so neither is ever sent.
export function toProductSearch(text: string): string | null {
	const search = text.trim().slice(0, PRODUCT_SEARCH_MAX_LENGTH).trimEnd();
	return search === '' ? null : search;
}

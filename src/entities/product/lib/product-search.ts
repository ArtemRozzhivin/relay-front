import { withoutHiddenCharacters } from '@/shared/lib';

import { PRODUCT_SEARCH_MAX_LENGTH } from '../config/product-limits';

// Relay refuses NUL, and a ?q= link could otherwise slip text a reader can't see into the page.
const CONTROL_CHARACTERS = /\p{Cc}/gu;

// Relay trims q and refuses one that is then empty or too long, so neither is ever sent.
export function toProductSearch(text: string): string | null {
	const visible = withoutHiddenCharacters(text.replace(CONTROL_CHARACTERS, ''));
	const search = visible.trim().slice(0, PRODUCT_SEARCH_MAX_LENGTH).trimEnd();
	return search === '' ? null : search;
}

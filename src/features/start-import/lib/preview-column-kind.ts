import { IMAGE_URL_COLUMN } from '../config';

export type PreviewColumnKind =
	'sku' | 'name' | 'price' | 'description' | 'image' | 'other';

const KINDS: ReadonlyMap<string, PreviewColumnKind> = new Map([
	['sku', 'sku'],
	['name', 'name'],
	['price', 'price'],
	['description', 'description'],
	[IMAGE_URL_COLUMN, 'image'],
]);

export function previewColumnKind(header: string): PreviewColumnKind {
	return KINDS.get(header.trim().toLowerCase()) ?? 'other';
}

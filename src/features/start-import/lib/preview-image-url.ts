import { IMAGE_URL_COLUMN, MAX_IMAGE_URL_LENGTH } from '../config';

export function isImageUrlColumn(header: string): boolean {
	return header.trim().toLowerCase() === IMAGE_URL_COLUMN;
}

export function previewImageUrl(cell: string): string | null {
	const text = cell.trim();
	if (text.length === 0 || text.length > MAX_IMAGE_URL_LENGTH) return null;

	let url: URL;
	try {
		url = new URL(text);
	} catch {
		return null;
	}

	return url.protocol === 'http:' || url.protocol === 'https:'
		? url.href
		: null;
}

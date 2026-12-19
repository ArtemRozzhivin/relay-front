import { IMAGE_URL_COLUMN } from './csv-file';

export const CSV_COLUMN_LABELS: ReadonlyMap<string, string> = new Map([
	['sku', 'SKU'],
	['name', 'Name'],
	['price', 'Price'],
	['currency', 'Currency'],
	['description', 'Description'],
	[IMAGE_URL_COLUMN, 'Image'],
]);

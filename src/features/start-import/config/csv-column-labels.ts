import { PRODUCT_FIELD_LABELS } from '@/entities/product';

import { IMAGE_URL_COLUMN } from './csv-file';

export const CSV_COLUMN_LABELS: ReadonlyMap<string, string> = new Map([
	['sku', PRODUCT_FIELD_LABELS.sku],
	['name', PRODUCT_FIELD_LABELS.name],
	['price', PRODUCT_FIELD_LABELS.price],
	['currency', PRODUCT_FIELD_LABELS.currency],
	['description', PRODUCT_FIELD_LABELS.description],
	[IMAGE_URL_COLUMN, PRODUCT_FIELD_LABELS.image],
]);

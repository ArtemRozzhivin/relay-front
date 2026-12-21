import { PRODUCT_FIELD_LABELS } from '@/entities/product';

import type { CsvColumn } from './csv-file';

export type PreviewColumnKind =
	'sku' | 'name' | 'price' | 'description' | 'image' | 'other';

export const CSV_COLUMNS: Record<
	CsvColumn,
	{ label: string; kind: PreviewColumnKind }
> = {
	sku: { label: PRODUCT_FIELD_LABELS.sku, kind: 'sku' },
	name: { label: PRODUCT_FIELD_LABELS.name, kind: 'name' },
	price: { label: PRODUCT_FIELD_LABELS.price, kind: 'price' },
	currency: { label: PRODUCT_FIELD_LABELS.currency, kind: 'other' },
	description: {
		label: PRODUCT_FIELD_LABELS.description,
		kind: 'description',
	},
	imageUrl: { label: PRODUCT_FIELD_LABELS.image, kind: 'image' },
};

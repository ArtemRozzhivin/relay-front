export const REQUIRED_CSV_COLUMNS = [
	'sku',
	'name',
	'price',
	'currency',
] as const;

export type RequiredCsvColumn = (typeof REQUIRED_CSV_COLUMNS)[number];

export const OPTIONAL_CSV_COLUMNS = ['description', 'imageUrl'] as const;

export const SAMPLE_CSV_HEADER = 'sku,name,price,currency,description,imageUrl';

// The slip's maxBytes, which the check needs before any slip is requested.
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

// The API refuses a row over 64 KiB, so a header it accepts always ends inside this read.
export const PREVIEW_BYTES = 64 * 1024;

export const PREVIEW_ROWS = 10;

// 64 KiB of commas is 65 000 cells: a record keeps its first 256 and only counts the rest.
export const MAX_PREVIEW_CELLS = 256;

export const PREVIEW_COLUMNS = 24;

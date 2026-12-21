export const REQUIRED_CSV_COLUMNS = [
	'sku',
	'name',
	'price',
	'currency',
] as const;

export type RequiredCsvColumn = (typeof REQUIRED_CSV_COLUMNS)[number];

export const OPTIONAL_CSV_COLUMNS = ['description', 'imageUrl'] as const;

export const CSV_COLUMN_NAMES = [
	...REQUIRED_CSV_COLUMNS,
	...OPTIONAL_CSV_COLUMNS,
] as const;

export type CsvColumn = (typeof CSV_COLUMN_NAMES)[number];

export const SAMPLE_CSV_HEADER = CSV_COLUMN_NAMES.join(',');

export const MAX_FILE_MB = 50;

// The slip's maxBytes, which the check needs before any slip is requested.
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

// The API refuses a row over 64 KiB, so a header it accepts always ends inside this read.
export const PREVIEW_BYTES = 64 * 1024;

export const PREVIEW_ROWS = 10;

// 64 KiB of commas is 65 000 cells: a record keeps its first 256 and only counts the rest.
export const MAX_PREVIEW_CELLS = 256;

export const PREVIEW_COLUMNS = 24;

// About two lines of the narrowest clamped column: shorter text is never cut, so needs no toggle.
export const CLAMPED_CELL_CHARS = 60;

export const MAX_IMAGE_URL_LENGTH = 2000;

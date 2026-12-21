import {
	type CsvColumn,
	MAX_FILE_MB,
	OPTIONAL_CSV_COLUMNS_TEXT,
	REQUIRED_CSV_COLUMNS_TEXT,
} from '@/features/start-import';

import { formatCount } from '@/shared/lib';

export const SAMPLE_CSV_FILE_NAME = 'relay-sample-products.csv';

export const SAMPLE_CSV_HREF = `/samples/${SAMPLE_CSV_FILE_NAME}`;

const FORMATS: readonly { column: CsvColumn; rule: string }[] = [
	{ column: 'price', rule: 'Like 19.99, with no thousands separators' },
	{ column: 'currency', rule: 'Three letters, such as EUR or USD' },
	{ column: 'imageUrl', rule: 'A public http or https link to an image' },
];

export const NEW_IMPORT_COPY = {
	title: 'New import',
	intro:
		'Upload a CSV file of your products to add them to your store, or to update the ones already in it.',
	rulesTitle: 'What the file needs',
	columnsTitle: 'Columns',
	requiredColumns: 'Required',
	optionalColumns: 'Optional',
	columnsNote:
		'Named in the first row, in any order and any case, and separated by commas.',
	formatsTitle: 'Formats',
	formats: FORMATS,
	sampleNote:
		'Not sure where to start? The sample holds ten products with every column filled in, ready to import as it is.',
	downloadSample: 'Download the sample CSV',
	rulesDisclosure: 'File rules',
	rules: [
		`The first row names the columns: ${REQUIRED_CSV_COLUMNS_TEXT} are required, ${OPTIONAL_CSV_COLUMNS_TEXT} are optional. Any order and any upper or lower case work; other columns are ignored.`,
		'Relay finds the columns by these names only: rename yours in the file before you upload it.',
		'Commas separate the columns, not semicolons. Put a cell that holds a comma or a " in double quotes, and write each " inside it twice.',
		'price is written like 19.99: up to 7 digits before the point and 2 after, with no thousands separators and no decimal comma.',
		'currency is a three-letter code, such as EUR or USD.',
		'imageUrl is a public http or https link, on port 80 or 443 and with no user name or password in it, to a JPEG, PNG, WebP, GIF or AVIF image of up to 10 MB. Links to your own computer or a private network fail.',
		'A sku holds up to 100 characters, a name up to 500, a description up to 5 000 and an imageUrl up to 2 000. An empty description or imageUrl is fine.',
		`The file can be up to ${MAX_FILE_MB} MB.`,
		'A row with a missing or wrong value is skipped and counted as invalid, and the other rows are still imported. The import then shows some skipped rows with their reason, and offers the full list as a report to download.',
		'A whole file is refused when more than half of its first 100 rows (of all its rows, in a shorter file) are invalid, or when a row is over 64 KB or has more than 1 000 cells.',
		'Your store holds as many products as your plan allows: rows past that are skipped as invalid, and the error report says why.',
	],
	reimportTitle: 'Importing again',
	reimport: [
		'A sku already in your store updates that product, never adds it twice.',
		'When a sku appears twice in one file, its last row wins.',
		'Products missing from the file are never deleted.',
		'Import and enrich skips the products already enriched and imaged as they are now. Every other product in the file goes through: new ones, ones never enriched (imported with Import only, say), and ones whose enrichment or image failed or whose name, description or image link changed. When Relay uses a paid AI model, their enrichment is paid for.',
	],
} as const;

export const storeUsageLine = (products: number, limit: number): string =>
	`${formatCount(products)} of ${formatCount(limit)} products in your store.`;

export const upgradeForProducts = (
	planName: string,
	products: number,
): string => `Upgrade to ${planName} for ${formatCount(products)} products`;

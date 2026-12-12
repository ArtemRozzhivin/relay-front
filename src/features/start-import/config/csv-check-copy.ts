export const CSV_CHECK_COPY = {
	notCsv: 'Choose a CSV file: its name must end in .csv.',
	empty: 'This file is empty.',
	tooLarge: 'This file is larger than 50 MB, the most Relay accepts.',
	unreadable: "This file couldn't be read. Choose it again.",
	noHeader:
		'This file has no header row Relay can read. Its first row must name the columns sku, name, price and currency.',
	semicolons:
		'This file separates its columns with semicolons. Relay reads commas only: save it again with commas between the columns.',
} as const;

export function missingColumnsMessage(missing: readonly string[]): string {
	return `The first row must name the columns sku, name, price and currency. Missing: ${missing.join(', ')}.`;
}

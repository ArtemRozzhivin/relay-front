// One grouping for every count the job views write ("3,200 rows read"),
// whatever the browser's locale: the copy around it is English.
const COUNT_FORMAT = new Intl.NumberFormat('en-US');

/** A whole count with thousands separators, as the job views show it. */
export function formatCount(value: number): string {
	return COUNT_FORMAT.format(value);
}

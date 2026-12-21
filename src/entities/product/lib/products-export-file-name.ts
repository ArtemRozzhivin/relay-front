// As Relay names the file: dated in UTC.
export function productsExportFileName(now: Date): string {
	return `products-${now.toISOString().slice(0, 10)}.csv`;
}

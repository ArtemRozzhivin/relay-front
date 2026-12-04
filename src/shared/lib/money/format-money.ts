// Fixed, like the date formatters, so the server and the browser render the
// same text and hydration never disagrees.
const DEFAULT_LOCALE = 'en-US';

export type FormatMoneyOptions = {
	/** BCP 47 locale; `en-US` by default. */
	locale?: string;
	/**
	 * More decimals than the currency's own, for small figures such as an AI
	 * cost estimate (`0.0012` USD reads as `$0.00` with the default 2).
	 */
	maximumFractionDigits?: number;
};

// A products page formats thousands of prices: build each formatter once.
const formatters = new Map<string, Intl.NumberFormat>();

function getFormatter(
	currency: string,
	locale: string,
	maximumFractionDigits: number | undefined,
): Intl.NumberFormat {
	const key = `${locale}|${currency}|${maximumFractionDigits ?? ''}`;
	let formatter = formatters.get(key);

	if (!formatter) {
		formatter = new Intl.NumberFormat(locale, {
			style: 'currency',
			currency,
			...(maximumFractionDigits === undefined ? {} : { maximumFractionDigits }),
		});
		formatters.set(key, formatter);
	}
	return formatter;
}

/**
 * Formats an amount of money for people, with `Intl.NumberFormat` in currency
 * style (X-FMT-01). The currency decides the decimals: `$19.99`, `¥1,999`.
 *
 * @param amount - In the currency's **major** unit. A Relay price is
 *   `priceCents / 100` for every currency, JPY included
 *   (`docs/relay/domain.md` §5).
 * @param currency - An ISO 4217 code (`USD`, `EUR`), as the API sends it.
 * @param options - `locale` and `maximumFractionDigits`.
 * @returns The formatted amount; `''` for a non-finite amount. A code `Intl`
 *   refuses (not three letters) gives the number and the code as they are,
 *   e.g. `"19.99 EURO"`, instead of throwing in the middle of a render.
 */
export function formatMoney(
	amount: number,
	currency: string,
	options: FormatMoneyOptions = {},
): string {
	if (!Number.isFinite(amount)) return '';

	const locale = options.locale ?? DEFAULT_LOCALE;

	try {
		return getFormatter(currency, locale, options.maximumFractionDigits).format(
			amount,
		);
	} catch {
		return `${amount} ${currency}`;
	}
}

// Fixed, so the server and the browser render the same text and hydration agrees.
const DEFAULT_LOCALE = 'en-US';

export type FormatMoneyOptions = {
	locale?: string;
	maximumFractionDigits?: number;
};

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

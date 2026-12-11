import { DISPLAY_LOCALE } from '../display-locale';

export type FormatMoneyOptions = {
	maximumFractionDigits?: number;
};

const formatters = new Map<string, Intl.NumberFormat>();

function getFormatter(
	currency: string,
	maximumFractionDigits: number | undefined,
): Intl.NumberFormat {
	const key = `${currency}|${maximumFractionDigits ?? ''}`;
	let formatter = formatters.get(key);

	if (!formatter) {
		formatter = new Intl.NumberFormat(DISPLAY_LOCALE, {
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

	try {
		return getFormatter(currency, options.maximumFractionDigits).format(amount);
	} catch {
		return `${amount} ${currency}`;
	}
}

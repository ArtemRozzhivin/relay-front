import { DISPLAY_LOCALE } from './display-locale';

const COUNT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE);

export function formatCount(value: number): string {
	return COUNT_FORMAT.format(value);
}

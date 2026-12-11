import { DISPLAY_LOCALE } from '../display-locale';

const DATE_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	month: 'short',
	day: 'numeric',
	year: 'numeric',
});

export function formatDate(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';

	return DATE_FORMAT.format(date);
}

import { DISPLAY_LOCALE } from '../display-locale';

const UTC_DATE_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	month: 'long',
	day: 'numeric',
	year: 'numeric',
	timeZone: 'UTC',
});

export function formatUtcDate(iso: string): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '';

	return UTC_DATE_FORMAT.format(date);
}

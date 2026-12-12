import { DISPLAY_LOCALE } from '../display-locale';

const relativeTimeFormatter = new Intl.RelativeTimeFormat(DISPLAY_LOCALE, {
	numeric: 'auto',
});

const JUST_NOW_SECONDS = 45;

// Its wording moves on by the minute at most, so a shown relative time needs no finer refresh.
export const RELATIVE_TIME_REFRESH_MS = 60_000;

// The viewer's clock may run behind the API's, so a moment it sees slightly ahead has just happened.
const CLOCK_SKEW_SECONDS = 2 * 60;

const WEEKS_PER_MONTH = 365 / 12 / 7;

const DIVISIONS: { amount: number; unit: Intl.RelativeTimeFormatUnit }[] = [
	{ amount: 60, unit: 'second' },
	{ amount: 60, unit: 'minute' },
	{ amount: 24, unit: 'hour' },
	{ amount: 7, unit: 'day' },
	{ amount: WEEKS_PER_MONTH, unit: 'week' },
	{ amount: 12, unit: 'month' },
	{ amount: Number.POSITIVE_INFINITY, unit: 'year' },
];

export function formatRelativeTime(iso: string): string {
	const timestamp = new Date(iso).getTime();
	if (Number.isNaN(timestamp)) {
		return '';
	}

	let duration = (timestamp - Date.now()) / 1000;

	if (duration > -JUST_NOW_SECONDS && duration < CLOCK_SKEW_SECONDS) {
		return 'just now';
	}

	for (const division of DIVISIONS) {
		// Rounded before the unit is picked, so 59.6 minutes reads "1 hour ago", not "60 minutes ago".
		const rounded = Math.round(duration);
		if (Math.abs(rounded) < division.amount) {
			return relativeTimeFormatter.format(rounded, division.unit);
		}
		duration /= division.amount;
	}

	return relativeTimeFormatter.format(Math.round(duration), 'year');
}

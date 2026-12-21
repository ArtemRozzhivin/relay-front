import { DISPLAY_LOCALE } from '../display-locale';

const COUNT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE);

export function formatCount(value: number): string {
	return COUNT_FORMAT.format(value);
}

export type CountNoun = { one: string; other: string };

export function nounFor(count: number, noun: CountNoun): string {
	return count === 1 ? noun.one : noun.other;
}

export function formatCappedCount(count: number, hasMore: boolean): string {
	return hasMore ? `${formatCount(count)}+` : formatCount(count);
}

export function formatShownCount(
	count: number,
	hasMore: boolean,
	noun: CountNoun,
): string {
	if (count === 0) return `No ${noun.other} to show.`;
	const shown = `${formatCount(count)} ${nounFor(count, noun)} shown`;
	return hasMore ? `${shown}, more to load.` : `${shown}.`;
}

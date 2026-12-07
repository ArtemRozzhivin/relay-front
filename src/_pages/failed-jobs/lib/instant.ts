export type InstantRange = { from?: string; to?: string };

// The API's z.iso.datetime({ offset: true }): seconds required, offsets up to ±23:59.
const ISO_INSTANT =
	/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/;

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/;

// The browser reports the year digit by digit while it is typed: 0002, 0020, 0202, then 2026.
const MIN_COMPLETE_YEAR = 1000;

const pad = (value: number, width = 2): string =>
	String(value).padStart(width, '0');

function localDateTime(date: Date): string {
	return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function localOffset(date: Date): string {
	const minutes = -date.getTimezoneOffset();
	const sign = minutes < 0 ? '-' : '+';
	const whole = Math.abs(minutes);
	return `${sign}${pad(Math.floor(whole / 60))}:${pad(whole % 60)}`;
}

export function isIsoInstant(value: string): boolean {
	const match = ISO_INSTANT.exec(value);
	if (match === null) return false;

	const [year, month, day, hours, minutes, seconds] = match
		.slice(1)
		.map(Number);
	const fields = new Date(0);
	fields.setUTCFullYear(year, month - 1, day);
	fields.setUTCHours(hours, minutes, seconds);
	// Date rolls 02-30 into March and 24:00 into the next day; the API refuses both.
	return fields.toISOString().slice(0, 19) === value.slice(0, 19);
}

export function isInvertedRange({ from, to }: InstantRange): boolean {
	return (
		from !== undefined && to !== undefined && Date.parse(from) >= Date.parse(to)
	);
}

export function localInputToInstant(value: string): string | undefined {
	const match = LOCAL_DATE_TIME.exec(value);
	if (match === null) return undefined;

	const [, year, month, day, hours, minutes, seconds = '0'] = match;
	const date = new Date(0);
	// Not new Date(year, …), which reads the years 0–99 as 1900–1999.
	date.setFullYear(Number(year), Number(month) - 1, Number(day));
	date.setHours(Number(hours), Number(minutes), Number(seconds), 0);
	if (Number.isNaN(date.getTime()) || date.getFullYear() < MIN_COMPLETE_YEAR) {
		return undefined;
	}

	// Read back from the Date, so a time skipped by a clock change gets the offset it lands in.
	return `${localDateTime(date)}:${pad(date.getSeconds())}${localOffset(date)}`;
}

export function instantToLocalInput(iso: string | undefined): string {
	if (iso === undefined) return '';
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? '' : localDateTime(date);
}

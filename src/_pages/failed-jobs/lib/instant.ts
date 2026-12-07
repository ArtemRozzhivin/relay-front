export type InstantRange = { from?: string; to?: string };

const ISO_INSTANT =
	/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/;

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
	return ISO_INSTANT.test(value) && !Number.isNaN(Date.parse(value));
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
	const date = new Date(
		Number(year),
		Number(month) - 1,
		Number(day),
		Number(hours),
		Number(minutes),
		Number(seconds),
	);
	if (Number.isNaN(date.getTime())) return undefined;

	// Read back from the Date, so a time skipped by a clock change gets the offset it lands in.
	return `${localDateTime(date)}:${pad(date.getSeconds())}${localOffset(date)}`;
}

export function instantToLocalInput(iso: string | undefined): string {
	if (iso === undefined) return '';
	const date = new Date(iso);
	return Number.isNaN(date.getTime()) ? '' : localDateTime(date);
}

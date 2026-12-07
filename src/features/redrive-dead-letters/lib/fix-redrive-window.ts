import type {
	FixedRedriveFilter,
	RedriveFilter,
} from '../model/redrive-filter';

function earlierEnd(userEnd: string | undefined, now: number): string {
	const nowIso = new Date(now).toISOString();
	if (userEnd === undefined) return nowIso;
	return Date.parse(userEnd) > now ? nowIso : userEnd;
}

export function fixRedriveWindow(
	filter: RedriveFilter,
	now: number,
): FixedRedriveFilter | null {
	const deadLetteredTo = earlierEnd(filter.deadLetteredTo, now);
	const { deadLetteredFrom } = filter;

	if (
		deadLetteredFrom !== undefined &&
		Date.parse(deadLetteredFrom) >= Date.parse(deadLetteredTo)
	) {
		return null;
	}

	return { ...filter, deadLetteredTo };
}

export function redriveFilterKey(filter: RedriveFilter): string {
	return JSON.stringify([
		filter.type ?? null,
		filter.errorCode,
		filter.deadLetteredFrom ?? null,
		filter.deadLetteredTo ?? null,
	]);
}

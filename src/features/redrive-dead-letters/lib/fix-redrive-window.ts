import { COMMIT_LAG_MARGIN_MS } from '../config';
import type {
	FixedRedriveFilter,
	RedriveFilter,
} from '../model/redrive-filter';

function earlierEnd(userEnd: string | undefined, latest: number): string {
	const latestIso = new Date(latest).toISOString();
	if (userEnd === undefined) return latestIso;
	return Date.parse(userEnd) > latest ? latestIso : userEnd;
}

export function fixRedriveWindow(
	filter: RedriveFilter,
	now: number,
): FixedRedriveFilter | null {
	const deadLetteredTo = earlierEnd(
		filter.deadLetteredTo,
		now - COMMIT_LAG_MARGIN_MS,
	);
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

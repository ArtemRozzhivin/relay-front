import type {
	FixedRedriveFilter,
	RedriveFilter,
} from '../model/redrive-filter';

function earlierEnd(
	userEnd: string | undefined,
	settledBefore: string,
): string {
	if (userEnd === undefined) return settledBefore;
	return Date.parse(userEnd) > Date.parse(settledBefore)
		? settledBefore
		: userEnd;
}

export function fixRedriveWindow(
	filter: RedriveFilter,
	settledBefore: string,
): FixedRedriveFilter | null {
	const deadLetteredTo = earlierEnd(filter.deadLetteredTo, settledBefore);
	const { deadLetteredFrom } = filter;

	if (
		deadLetteredFrom !== undefined &&
		Date.parse(deadLetteredFrom) >= Date.parse(deadLetteredTo)
	) {
		return null;
	}

	return { ...filter, deadLetteredTo };
}

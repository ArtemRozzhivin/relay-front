export type RealtimeCounts = {
	readonly jobEvents: number;
	readonly connects: number;
};

// Callers only compare two reads of these, so nothing resets them: a reset could hide a change.
let jobEvents = 0;
let connects = 0;

export function countJobEvent(): void {
	jobEvents += 1;
}

export function countSocketConnect(): void {
	connects += 1;
}

export function realtimeCounts(): RealtimeCounts {
	return { jobEvents, connects };
}

export function reconnectedSince(before: RealtimeCounts): boolean {
	return connects !== before.connects;
}

export function realtimeMovedSince(before: RealtimeCounts): boolean {
	return jobEvents !== before.jobEvents || reconnectedSince(before);
}

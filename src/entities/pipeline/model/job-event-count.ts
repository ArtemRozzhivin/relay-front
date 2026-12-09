// Only ever compared with an earlier read of itself, so it is never reset.
let jobEventCount = 0;

export function countJobEvent(): void {
	jobEventCount += 1;
}

export function countedJobEvents(): number {
	return jobEventCount;
}

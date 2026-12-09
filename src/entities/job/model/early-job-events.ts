import { jobEventFields } from '../lib/job-event-fields';
import { isNewerJobCopy } from '../lib/newest-job';
import type { Job } from './job';
import type { JobUpdatedEvent } from './job-updated-event';

// An answer lands within seconds of its job's first events; a minute leaves room for a slow network.
const EARLY_EVENT_TTL_MS = 60_000;
// A running pipeline sends events for many jobs this tab never acted on.
const MAX_EARLY_EVENTS = 100;

type EarlyEvent = { event: JobUpdatedEvent; at: number };

// Kept in arrival order, so the oldest come first.
const earlyEvents = new Map<string, EarlyEvent>();

function forgetStale(now: number): void {
	for (const [id, { at }] of earlyEvents) {
		if (earlyEvents.size <= MAX_EARLY_EVENTS && now - at < EARLY_EVENT_TTL_MS) {
			return;
		}
		earlyEvents.delete(id);
	}
}

export function rememberEarlyJobEvent(event: JobUpdatedEvent): void {
	const kept = earlyEvents.get(event.id)?.event;
	if (kept && !isNewerJobCopy(event, kept)) return;

	const now = Date.now();
	earlyEvents.delete(event.id);
	earlyEvents.set(event.id, { event, at: now });
	forgetStale(now);
}

export function withEarlyJobEvent(job: Job): Job {
	forgetStale(Date.now());
	const event = earlyEvents.get(job.id)?.event;
	earlyEvents.delete(job.id);

	return event && isNewerJobCopy(event, job)
		? Object.assign({ ...job }, jobEventFields(event))
		: job;
}

export function forgetEarlyJobEvents(): void {
	earlyEvents.clear();
}

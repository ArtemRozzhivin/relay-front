import { jobEventFields } from '../lib/job-event-fields';
import { isJobFinal } from '../lib/job-status-view';
import { isNewerJobCopy } from '../lib/newest-job';
import type { Job } from './job';
import type { JobUpdatedEvent } from './job-updated-event';

// An answer lands within seconds of its job's first events; a minute leaves room for a slow network.
const EARLY_EVENT_TTL_MS = 60_000;
// Above the largest burst the API sends at once: a bulk retry publishes up to 1000 events.
const MAX_EARLY_EVENTS = 2000;

type EarlyEvent = { event: JobUpdatedEvent; at: number };

export type EarlyEventsMark = { readonly at: number; readonly capped: number };

// Each in arrival order, so the oldest come first. A lost unfinished event is made up for by the
// job's next one, which finds the answer's copy; a final job sends none, so those go last.
const unfinishedEvents = new Map<string, EarlyEvent>();
const finalEvents = new Map<string, EarlyEvent>();
let finalEventsCapped = 0;

function forgetExpired(events: Map<string, EarlyEvent>, now: number): void {
	for (const [id, { at }] of events) {
		if (now - at < EARLY_EVENT_TTL_MS) return;
		events.delete(id);
	}
}

function forgetOldest(events: Map<string, EarlyEvent>): void {
	const [oldest] = events.keys();
	if (oldest !== undefined) events.delete(oldest);
}

function forgetStale(now: number): void {
	forgetExpired(unfinishedEvents, now);
	forgetExpired(finalEvents, now);
	while (unfinishedEvents.size + finalEvents.size > MAX_EARLY_EVENTS) {
		if (unfinishedEvents.size > 0) {
			forgetOldest(unfinishedEvents);
		} else {
			forgetOldest(finalEvents);
			finalEventsCapped += 1;
		}
	}
}

function takeEarlyEvent(id: string): JobUpdatedEvent | undefined {
	const kept = finalEvents.get(id) ?? unfinishedEvents.get(id);
	finalEvents.delete(id);
	unfinishedEvents.delete(id);
	return kept?.event;
}

export function rememberEarlyJobEvent(event: JobUpdatedEvent): void {
	const kept = finalEvents.get(event.id) ?? unfinishedEvents.get(event.id);
	if (kept && !isNewerJobCopy(event, kept.event)) return;

	takeEarlyEvent(event.id);
	// performance.now(), not Date.now(): a system clock change mustn't expire an event.
	const now = performance.now();
	const events = isJobFinal(event.status) ? finalEvents : unfinishedEvents;
	events.set(event.id, { event, at: now });
	forgetStale(now);
}

export function withEarlyJobEvent(job: Job): Job {
	forgetStale(performance.now());
	const event = takeEarlyEvent(job.id);

	return event && isNewerJobCopy(event, job)
		? Object.assign({ ...job }, jobEventFields(event))
		: job;
}

export function earlyEventsMark(): EarlyEventsMark {
	return { at: performance.now(), capped: finalEventsCapped };
}

// Only an answer out longer than an event is kept, or across a final event pushed out, can miss one.
export function earlyEventMayBeLost(mark: EarlyEventsMark): boolean {
	return (
		performance.now() - mark.at >= EARLY_EVENT_TTL_MS ||
		finalEventsCapped !== mark.capped
	);
}

export function forgetEarlyJobEvents(): void {
	unfinishedEvents.clear();
	finalEvents.clear();
}

import { afterEach, describe, expect, it, vi } from 'vitest';

import { FIXTURE_TIMES, job, jobUpdatedEvent } from '@/__tests__/fixtures';

import {
	earlyEventMayBeLost,
	earlyEventsMark,
	forgetEarlyJobEvents,
	rememberEarlyJobEvent,
	withEarlyJobEvent,
} from './early-job-events';
import type { Job } from './job';

const NOW = Date.parse('2026-12-01T09:00:05.000Z');
const LATER = '2026-12-01T09:00:09.000Z';
const AN_HOUR = 3_600_000;

const queued = () => job({ status: 'QUEUED' });

const runningEvent = (answer: Job) =>
	jobUpdatedEvent(answer, {
		status: 'RUNNING',
		attempts: 1,
		updatedAt: FIXTURE_TIMES.progressed,
	});

const deadEvent = (answer: Job) =>
	jobUpdatedEvent(answer, {
		status: 'DEAD_LETTERED',
		attempts: 1,
		updatedAt: LATER,
	});

afterEach(() => {
	vi.useRealTimers();
});

describe('early job events', () => {
	it('WHEN events for one job arrive out of order THEN its answer takes the newest', () => {
		const answer = queued();
		rememberEarlyJobEvent(
			jobUpdatedEvent(answer, {
				status: 'SUCCEEDED',
				attempts: 1,
				updatedAt: LATER,
			}),
		);
		rememberEarlyJobEvent(
			jobUpdatedEvent(answer, {
				status: 'RUNNING',
				attempts: 1,
				updatedAt: FIXTURE_TIMES.progressed,
			}),
		);

		expect(withEarlyJobEvent(answer)).toMatchObject({
			status: 'SUCCEEDED',
			updatedAt: LATER,
		});
	});

	it('WHEN an answer has taken its event THEN a later answer for that job finds none', () => {
		const answer = queued();
		rememberEarlyJobEvent(deadEvent(answer));

		withEarlyJobEvent(answer);

		expect(withEarlyJobEvent(answer)).toBe(answer);
	});

	it('WHEN the answer comes just under a minute after the event THEN the event still applies', () => {
		vi.useFakeTimers({ toFake: ['Date', 'performance'], now: NOW });
		const answer = queued();
		rememberEarlyJobEvent(deadEvent(answer));

		vi.advanceTimersByTime(59_999);

		expect(withEarlyJobEvent(answer).status).toBe('DEAD_LETTERED');
	});

	it('WHEN a job gets no answer for a minute THEN its event is forgotten', () => {
		vi.useFakeTimers({ toFake: ['Date', 'performance'], now: NOW });
		const neverAnswered = queued();
		rememberEarlyJobEvent(deadEvent(neverAnswered));

		vi.advanceTimersByTime(60_000);

		expect(withEarlyJobEvent(neverAnswered)).toBe(neverAnswered);
	});

	it('WHEN the system clock is set an hour ahead before the answer THEN the event still applies', () => {
		vi.useFakeTimers({ toFake: ['Date', 'performance'], now: NOW });
		const answer = queued();
		rememberEarlyJobEvent(deadEvent(answer));

		vi.setSystemTime(NOW + AN_HOUR);

		expect(withEarlyJobEvent(answer).status).toBe('DEAD_LETTERED');
	});

	it('WHEN a bulk retry sends 1000 events of other jobs before the answer THEN the answer still takes its final event', () => {
		const answer = queued();
		rememberEarlyJobEvent(deadEvent(answer));

		for (let index = 0; index < 1000; index += 1) {
			rememberEarlyJobEvent(deadEvent(queued()));
		}

		expect(withEarlyJobEvent(answer).status).toBe('DEAD_LETTERED');
	});

	it('WHEN more than 2000 events wait THEN the unfinished ones are forgotten first, the oldest first', () => {
		const finished = queued();
		const running = Array.from({ length: 2000 }, queued);
		rememberEarlyJobEvent(deadEvent(finished));

		for (const answer of running) rememberEarlyJobEvent(runningEvent(answer));

		expect(withEarlyJobEvent(running[0])).toBe(running[0]);
		expect(withEarlyJobEvent(running[1]).status).toBe('RUNNING');
		expect(withEarlyJobEvent(finished).status).toBe('DEAD_LETTERED');
	});

	it('WHEN more than 2000 final events wait THEN the oldest is forgotten first', () => {
		const answers = Array.from({ length: 2001 }, queued);

		for (const answer of answers) rememberEarlyJobEvent(deadEvent(answer));

		expect(withEarlyJobEvent(answers[0])).toBe(answers[0]);
		expect(withEarlyJobEvent(answers[1]).status).toBe('DEAD_LETTERED');
		expect(withEarlyJobEvent(answers[2000]).status).toBe('DEAD_LETTERED');
	});

	it('WHEN the events are forgotten THEN no answer takes one', () => {
		const answer = queued();
		rememberEarlyJobEvent(deadEvent(answer));

		forgetEarlyJobEvents();

		expect(withEarlyJobEvent(answer)).toBe(answer);
	});

	it('WHEN an answer is out under a minute and nothing final is pushed out THEN no event of it can be lost', () => {
		vi.useFakeTimers({ toFake: ['performance'] });
		const mark = earlyEventsMark();
		for (let index = 0; index < 2001; index += 1) {
			rememberEarlyJobEvent(runningEvent(queued()));
		}

		vi.advanceTimersByTime(59_999);

		expect(earlyEventMayBeLost(mark)).toBe(false);
	});

	it('WHEN an answer is out for a minute THEN an event of it may be lost', () => {
		vi.useFakeTimers({ toFake: ['performance'] });
		const mark = earlyEventsMark();

		vi.advanceTimersByTime(60_000);

		expect(earlyEventMayBeLost(mark)).toBe(true);
	});

	it('WHEN a final event is pushed out while an answer is out THEN an event of it may be lost', () => {
		const mark = earlyEventsMark();

		for (let index = 0; index < 2001; index += 1) {
			rememberEarlyJobEvent(deadEvent(queued()));
		}

		expect(earlyEventMayBeLost(mark)).toBe(true);
	});
});

import { afterEach, describe, expect, it, vi } from 'vitest';

import { FIXTURE_TIMES, job, jobUpdatedEvent } from '@/__tests__/fixtures';

import {
	forgetEarlyJobEvents,
	rememberEarlyJobEvent,
	withEarlyJobEvent,
} from './early-job-events';
import type { Job } from './job';

const NOW = Date.parse('2026-12-01T09:00:05.000Z');
const LATER = '2026-12-01T09:00:09.000Z';

const queued = () => job({ status: 'QUEUED' });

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
		vi.useFakeTimers({ toFake: ['Date'], now: NOW });
		const answer = queued();
		rememberEarlyJobEvent(deadEvent(answer));

		vi.setSystemTime(NOW + 59_999);

		expect(withEarlyJobEvent(answer).status).toBe('DEAD_LETTERED');
	});

	it('WHEN a job gets no answer for a minute THEN its event is forgotten', () => {
		vi.useFakeTimers({ toFake: ['Date'], now: NOW });
		const neverAnswered = queued();
		rememberEarlyJobEvent(deadEvent(neverAnswered));

		vi.setSystemTime(NOW + 60_000);

		expect(withEarlyJobEvent(neverAnswered)).toBe(neverAnswered);
	});

	it('WHEN more than 100 jobs have events waiting THEN the oldest is forgotten first', () => {
		const answers = Array.from({ length: 101 }, queued);

		for (const answer of answers) rememberEarlyJobEvent(deadEvent(answer));

		expect(withEarlyJobEvent(answers[0])).toBe(answers[0]);
		expect(withEarlyJobEvent(answers[1]).status).toBe('DEAD_LETTERED');
		expect(withEarlyJobEvent(answers[100]).status).toBe('DEAD_LETTERED');
	});

	it('WHEN the events are forgotten THEN no answer takes one', () => {
		const answer = queued();
		rememberEarlyJobEvent(deadEvent(answer));

		forgetEarlyJobEvents();

		expect(withEarlyJobEvent(answer)).toBe(answer);
	});
});

'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

import { type Job, jobApi } from '@/entities/job';

import { getRelayError } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';

import type { ProductJobType } from '../config';
import {
	forgetBatch,
	forgetSentJob,
	getProductBatches,
	isSending,
	type KeptBatch,
	noteJobStatus,
	PRODUCT_JOB_TYPES,
	recordSentJob,
} from './product-batches';

type JobDispatch = ThunkDispatch<unknown, unknown, UnknownAction>;

type Reading = 'read' | 'unread' | 'rate-limited';

// Each connect, each dialog and each press can ask: one reading at a time, and none within this.
const SETTLE_GAP_MS = 30_000;
const READS_AT_ONCE = 5;
const JOBS_PAGE_SIZE = 100;
const MAX_JOB_PAGES = 3;
// Relay's clock and this one disagree a little: read back this far before the oldest kept batch.
const CLOCK_SKEW_MS = 5 * 60_000;
// A request given up on may still be committing: "not found" means never only this long after the last send.
const UNCOMMITTED_AFTER_MS = 2 * 60_000;

let running: Promise<void> | null = null;
let lastSettledAt = Number.NEGATIVE_INFINITY;
const listeners = new Set<() => void>();

function setRunning(next: Promise<void> | null): void {
	running = next;
	for (const listener of listeners) listener();
}

const isRateLimited = (error: unknown): boolean =>
	getRelayError(error).code === API_ERROR_CODES.TOO_MANY_REQUESTS;

async function readSentJob(
	dispatch: JobDispatch,
	id: string,
): Promise<Reading> {
	const { data, error } = await dispatch(
		jobApi.endpoints.getJob.initiate(id, {
			subscribe: false,
			forceRefetch: true,
		}),
	);
	if (data !== undefined) {
		noteJobStatus(id, data.status);
		return 'read';
	}
	if (getRelayError(error).code === API_ERROR_CODES.JOB_NOT_FOUND) {
		forgetSentJob(id);
		return 'read';
	}
	return isRateLimited(error) ? 'rate-limited' : 'unread';
}

// The socket says nothing of what ended while it was down, or before this page loaded.
async function recheckSentJobs(dispatch: JobDispatch): Promise<Reading> {
	const ids = getProductBatches()
		.sent.filter((job) => job.finishedAt === null)
		.map((job) => job.id);
	for (let at = 0; at < ids.length; at += READS_AT_ONCE) {
		const readings = await Promise.all(
			ids.slice(at, at + READS_AT_ONCE).map((id) => readSentJob(dispatch, id)),
		);
		if (readings.includes('rate-limited')) return 'rate-limited';
	}
	return 'read';
}

// Every job of the type created after `readBackTo` is in `byKey`.
type JobsRead = { byKey: Map<string, Job>; readBackTo: number };

async function readJobsSince(
	dispatch: JobDispatch,
	type: ProductJobType,
	since: number,
): Promise<JobsRead | 'unread' | 'rate-limited'> {
	const byKey = new Map<string, Job>();
	let readBackTo = Number.POSITIVE_INFINITY;
	let cursor: string | undefined;
	for (let page = 0; page < MAX_JOB_PAGES; page += 1) {
		const { data, error } = await dispatch(
			jobApi.endpoints.readJobsPage.initiate(
				{ type, limit: JOBS_PAGE_SIZE, cursor },
				{ subscribe: false, forceRefetch: true },
			),
		);
		if (data === undefined) {
			return isRateLimited(error) ? 'rate-limited' : 'unread';
		}

		for (const job of data.items) byKey.set(job.idempotencyKey, job);
		if (data.nextCursor === null) {
			return { byKey, readBackTo: Number.NEGATIVE_INFINITY };
		}
		const oldest = data.items.at(-1);
		if (oldest !== undefined) readBackTo = Date.parse(oldest.createdAt);
		if (readBackTo < since) return { byKey, readBackTo };
		cursor = data.nextCursor;
	}
	return { byKey, readBackTo };
}

const createdSince = (batch: KeptBatch): number => batch.keptAt - CLOCK_SKEW_MS;

function settleKept(
	type: ProductJobType,
	kept: readonly KeptBatch[],
	{ byKey, readBackTo }: JobsRead,
): void {
	const now = Date.now();
	for (const batch of kept) {
		if (isSending(batch.key)) continue;
		const job = byKey.get(batch.key);
		if (job !== undefined) {
			forgetBatch(type, batch.key);
			recordSentJob(type, job, batch.skus);
		} else if (
			readBackTo < createdSince(batch) &&
			now - batch.lastSentAt >= UNCOMMITTED_AFTER_MS
		) {
			forgetBatch(type, batch.key);
		}
	}
}

// A lost answer leaves a key Relay may or may not have used: its own job list says which.
async function reconcileKept(
	dispatch: JobDispatch,
	owner: string | null,
): Promise<Reading> {
	for (const type of PRODUCT_JOB_TYPES) {
		const kept = getProductBatches().kept[type].filter(
			(batch) => !isSending(batch.key),
		);
		if (kept.length === 0) continue;

		const since = Math.min(...kept.map(createdSince));
		const jobs = await readJobsSince(dispatch, type, since);
		if (jobs === 'rate-limited') return 'rate-limited';
		// Signed out, or another account, while the list was out: what it found isn't this tab's now.
		if (getProductBatches().owner !== owner) return 'read';
		if (jobs !== 'unread') settleKept(type, kept, jobs);
	}
	return 'read';
}

async function settle(dispatch: JobDispatch): Promise<void> {
	const { owner } = getProductBatches();
	if ((await reconcileKept(dispatch, owner)) === 'rate-limited') return;
	await recheckSentJobs(dispatch);
}

export function settleProductBatches(dispatch: JobDispatch): Promise<void> {
	if (running !== null) return running;
	if (performance.now() - lastSettledAt < SETTLE_GAP_MS) {
		return Promise.resolve();
	}

	const { kept, sent } = getProductBatches();
	const hasWork =
		sent.some((job) => job.finishedAt === null) ||
		PRODUCT_JOB_TYPES.some((type) => kept[type].length > 0);
	if (!hasWork) return Promise.resolve();

	const settling = settle(dispatch).finally(() => {
		lastSettledAt = performance.now();
		setRunning(null);
	});
	setRunning(settling);
	return settling;
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function useIsSettling(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => running !== null,
		() => false,
	);
}

export function useSettleProductBatches(): () => Promise<void> {
	const dispatch = useDispatch<JobDispatch>();
	return useCallback(() => settleProductBatches(dispatch), [dispatch]);
}

export function forgetSettleTimingForTests(): void {
	lastSettledAt = Number.NEGATIVE_INFINITY;
	setRunning(null);
}

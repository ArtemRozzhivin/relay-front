'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { useDispatch } from 'react-redux';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

import { type Job, readJob, readJobsPage } from '@/entities/job';

import { API_ERROR_CODES, API_MAX_PAGE_LIMIT } from '@/shared/config';
import type { RelayError } from '@/shared/types';

import {
	BATCH_JOB_TYPES,
	CLOCK_SKEW_MS,
	MAX_JOB_PAGES,
	type ProductJobType,
	READS_AT_ONCE,
	SETTLE_GAP_MS,
	UNCOMMITTED_AFTER_MS,
} from '../config';
import { batchState, type Reading } from './batch-state';
import {
	forgetBatch,
	forgetSentJob,
	getProductBatches,
	isSending,
	type KeptBatch,
	noteJobStatus,
	recordSentJob,
	unfinishedJobs,
} from './product-batches';

type JobDispatch = ThunkDispatch<unknown, unknown, UnknownAction>;

const { settling: running, settledAt: lastSettledAt } = batchState;
const listeners = new Set<() => void>();

function notify(): void {
	for (const listener of listeners) listener();
}

type Unread = Exclude<Reading, 'read'>;

const failedReading = (error: RelayError): Unread =>
	error.code === API_ERROR_CODES.TOO_MANY_REQUESTS ? 'rate-limited' : 'unread';

const createdSince = (batch: KeptBatch): number => batch.keptAt - CLOCK_SKEW_MS;

// The jobs of a type created after `readBackTo`, as the list stood from `readFrom` on.
type JobsRead = {
	byKey: Map<string, Job>;
	byId: Map<string, Job>;
	readBackTo: number;
	readFrom: number;
};

// Newest first, until it reaches back to `since` and has seen every id asked for.
async function readJobsOfType(
	dispatch: JobDispatch,
	type: ProductJobType,
	since: number,
	ids: readonly string[],
): Promise<JobsRead | Unread> {
	const read: JobsRead = {
		byKey: new Map(),
		byId: new Map(),
		readBackTo: Number.POSITIVE_INFINITY,
		readFrom: Date.now(),
	};
	let cursor: string | undefined;
	for (let page = 0; page < MAX_JOB_PAGES; page += 1) {
		const answer = await dispatch(
			readJobsPage({ type, limit: API_MAX_PAGE_LIMIT, cursor }),
		);
		if (!answer.ok) return failedReading(answer.error);

		for (const job of answer.data.items) {
			read.byKey.set(job.idempotencyKey, job);
			read.byId.set(job.id, job);
		}
		if (answer.data.nextCursor === null) {
			return { ...read, readBackTo: Number.NEGATIVE_INFINITY };
		}
		const oldest = answer.data.items.at(-1);
		if (oldest !== undefined) read.readBackTo = Date.parse(oldest.createdAt);
		const hasEveryId = ids.every((id) => read.byId.has(id));
		if (read.readBackTo < since && hasEveryId) return read;
		cursor = answer.data.nextCursor;
	}
	return read;
}

// Judged as each batch is now: one sent again while the list was out may be committing still.
function settleKept(type: ProductJobType, read: JobsRead): void {
	for (const batch of getProductBatches().kept[type]) {
		if (isSending(batch.key)) continue;
		const job = read.byKey.get(batch.key);
		if (job !== undefined) {
			forgetBatch(type, batch.key);
			recordSentJob(type, job, batch.skus);
		} else if (
			read.readBackTo < createdSince(batch) &&
			read.readFrom - batch.lastSentAt >= UNCOMMITTED_AFTER_MS
		) {
			forgetBatch(type, batch.key);
		}
	}
}

async function readSentJob(
	dispatch: JobDispatch,
	id: string,
): Promise<Reading> {
	const answer = await dispatch(readJob(id));
	if (answer.ok) {
		noteJobStatus(id, answer.data.status);
		return 'read';
	}
	if (answer.error.code === API_ERROR_CODES.JOB_NOT_FOUND) {
		forgetSentJob(id);
		return 'read';
	}
	return failedReading(answer.error);
}

// Only what the list didn't show is read one by one.
async function settleSent(
	dispatch: JobDispatch,
	ids: readonly string[],
	read: JobsRead,
): Promise<Reading> {
	const unlisted: string[] = [];
	for (const id of ids) {
		const job = read.byId.get(id);
		if (job !== undefined) noteJobStatus(id, job.status);
		else if (read.readBackTo === Number.NEGATIVE_INFINITY) forgetSentJob(id);
		else unlisted.push(id);
	}
	for (let at = 0; at < unlisted.length; at += READS_AT_ONCE) {
		const readings = await Promise.all(
			unlisted
				.slice(at, at + READS_AT_ONCE)
				.map((id) => readSentJob(dispatch, id)),
		);
		if (readings.includes('rate-limited')) return 'rate-limited';
	}
	return 'read';
}

// The socket says nothing of what ended while it was down, and a lost answer leaves a key Relay
// may or may not have used: the type's own job list says which.
async function settleType(
	dispatch: JobDispatch,
	type: ProductJobType,
): Promise<Reading> {
	const batches = getProductBatches();
	const kept = batches.kept[type].filter((batch) => !isSending(batch.key));
	// Taken before the list is read: a job recorded while it is out may be missing from it.
	const ids = unfinishedJobs(batches, type).map((job) => job.id);
	if (kept.length === 0 && ids.length === 0) return 'read';

	const since =
		kept.length === 0
			? Number.POSITIVE_INFINITY
			: Math.min(...kept.map(createdSince));
	const read = await readJobsOfType(dispatch, type, since, ids);
	if (typeof read === 'string') return read;
	// Signed out, or another account, while the list was out: what it found isn't this tab's now.
	if (getProductBatches().owner !== batches.owner) return 'read';

	settleKept(type, read);
	return settleSent(dispatch, ids, read);
}

function hasWork(type: ProductJobType): boolean {
	const batches = getProductBatches();
	return (
		batches.kept[type].length > 0 || unfinishedJobs(batches, type).length > 0
	);
}

function settleOnce(
	dispatch: JobDispatch,
	type: ProductJobType,
): Promise<Reading> {
	const current = running.get(type);
	if (current !== undefined) return current;
	const settledAt = lastSettledAt.get(type) ?? Number.NEGATIVE_INFINITY;
	if (performance.now() - settledAt < SETTLE_GAP_MS || !hasWork(type)) {
		return Promise.resolve('read');
	}

	const settling = settleType(dispatch, type).finally(() => {
		lastSettledAt.set(type, performance.now());
		running.delete(type);
		notify();
	});
	running.set(type, settling);
	notify();
	return settling;
}

export async function settleProductBatches(
	dispatch: JobDispatch,
	types: readonly ProductJobType[] = BATCH_JOB_TYPES,
): Promise<void> {
	for (const type of types) {
		if ((await settleOnce(dispatch, type)) === 'rate-limited') return;
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function useIsSettling(type: ProductJobType): boolean {
	return useSyncExternalStore(
		subscribe,
		() => running.has(type),
		() => false,
	);
}

export function useSettleProductBatches(): (
	types: readonly ProductJobType[],
) => Promise<void> {
	const dispatch = useDispatch<JobDispatch>();
	return useCallback(
		(types: readonly ProductJobType[]) => settleProductBatches(dispatch, types),
		[dispatch],
	);
}

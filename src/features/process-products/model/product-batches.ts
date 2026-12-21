'use client';

import { useSyncExternalStore } from 'react';

import {
	isJobFinal,
	type Job,
	type JobStatus,
	type JobUpdatedEvent,
} from '@/entities/job';

import {
	isRecord,
	isUuid,
	readSessionJson,
	writeSessionJson,
} from '@/shared/lib';

import {
	ALLOWANCE_TAKEN_WITHIN_MS,
	BATCH_JOB_TYPES,
	EARLY_STATUS_KEPT_MS,
	MAX_EARLY_STATUSES,
	PRODUCT_ACTION_LIMITS,
	type ProductAction,
	type ProductJobType,
} from '../config';
import type { Batch, SendContext } from '../lib';
import { batchState, STORAGE_PREFIX } from './batch-state';

export type KeptBatch = Batch & { keptAt: number; lastSentAt: number };

export type SentJob = {
	id: string;
	type: ProductJobType;
	skus: string[];
	startedAt: number | null;
	finishedAt: number | null;
};

export type ProductBatches = {
	owner: string | null;
	kept: Readonly<Record<ProductJobType, readonly KeptBatch[]>>;
	sent: readonly SentJob[];
};

// Per tab: a reload must still replay an unanswered batch's key and count the jobs this tab started.
const keptKey = (type: ProductJobType): string => `${STORAGE_PREFIX}${type}`;
const SENT_KEY = `${STORAGE_PREFIX}sent`;
const OWNER_KEY = `${STORAGE_PREFIX}owner`;

const byType = <T>(
	value: (type: ProductJobType) => T,
): Record<ProductJobType, T> =>
	Object.fromEntries(
		BATCH_JOB_TYPES.map((type) => [type, value(type)]),
	) as Record<ProductJobType, T>;

const NONE: ProductBatches = { owner: null, kept: byType(() => []), sent: [] };

const listeners = new Set<() => void>();
const { sending, earlyStatuses } = batchState;

const isTime = (value: unknown): value is number =>
	typeof value === 'number' && Number.isFinite(value);

const isSkuList = (value: unknown): value is string[] =>
	Array.isArray(value) &&
	value.length > 0 &&
	value.every((sku) => typeof sku === 'string');

const isKeptBatch = (value: unknown): value is KeptBatch =>
	isRecord(value) &&
	typeof value.key === 'string' &&
	isUuid(value.key) &&
	isSkuList(value.skus) &&
	isTime(value.keptAt) &&
	isTime(value.lastSentAt);

const isBatchJobType = (value: unknown): value is ProductJobType =>
	BATCH_JOB_TYPES.some((type) => type === value);

const isSentJob = (value: unknown): value is SentJob =>
	isRecord(value) &&
	typeof value.id === 'string' &&
	isUuid(value.id) &&
	isBatchJobType(value.type) &&
	isSkuList(value.skus) &&
	(value.startedAt === null || isTime(value.startedAt)) &&
	(value.finishedAt === null || isTime(value.finishedAt));

const readList = <T>(
	key: string,
	isItem: (value: unknown) => value is T,
): T[] => {
	const stored = readSessionJson(key);
	return Array.isArray(stored) ? stored.filter(isItem) : [];
};

const writeList = (key: string, list: readonly unknown[]): void =>
	writeSessionJson(key, list.length === 0 ? null : list);

function load(): ProductBatches {
	const owner = readSessionJson(OWNER_KEY);
	return {
		owner: typeof owner === 'string' ? owner : null,
		kept: byType((type) => readList(keptKey(type), isKeptBatch)),
		sent: readList(SENT_KEY, isSentJob),
	};
}

export function getProductBatches(): ProductBatches {
	batchState.record ??= load();
	return batchState.record;
}

function commit(next: ProductBatches): void {
	batchState.record = next;
	writeSessionJson(OWNER_KEY, next.owner);
	for (const type of BATCH_JOB_TYPES) writeList(keptKey(type), next.kept[type]);
	writeList(SENT_KEY, next.sent);
	for (const listener of listeners) listener();
}

const sameItems = <T>(next: readonly T[], current: readonly T[]): boolean =>
	next.length === current.length &&
	next.every((item, at) => item === current[at]);

function withKept(
	type: ProductJobType,
	change: (kept: readonly KeptBatch[]) => readonly KeptBatch[],
): void {
	const current = getProductBatches();
	const kept = change(current.kept[type]);
	if (sameItems(kept, current.kept[type])) return;
	commit({ ...current, kept: { ...current.kept, [type]: kept } });
}

function withSent(change: (sent: readonly SentJob[]) => SentJob[]): void {
	const current = getProductBatches();
	const sent = change(current.sent);
	if (sameItems(sent, current.sent)) return;
	commit({ ...current, sent });
}

export const isSending = (key: string): boolean => sending.has(key);

// Kept before it goes, so a reload while it is out replays its key; a replay keeps its first time.
export function startSending(type: ProductJobType, batch: Batch): void {
	sending.add(batch.key);
	const now = Date.now();
	withKept(type, (kept) => {
		const earlier = kept.find(({ key }) => key === batch.key);
		return [
			...kept.filter(({ key }) => key !== batch.key),
			{
				skus: batch.skus,
				key: batch.key,
				keptAt: earlier?.keptAt ?? now,
				lastSentAt: now,
			},
		];
	});
}

export function stopSending(
	type: ProductJobType,
	key: string,
	{ keep }: { keep: boolean },
): void {
	sending.delete(key);
	if (!keep) forgetBatch(type, key);
}

export function forgetBatch(type: ProductJobType, key: string): void {
	withKept(type, (kept) => kept.filter((batch) => batch.key !== key));
}

const progress = (status: JobStatus): number => {
	if (isJobFinal(status)) return 2;
	return status === 'RUNNING' ? 1 : 0;
};

function rememberEarlyStatus(id: string, status: JobStatus): void {
	const kept = earlyStatuses.get(id);
	if (kept !== undefined && progress(kept.status) > progress(status)) return;

	earlyStatuses.delete(id);
	// performance.now(), not Date.now(): a system clock change mustn't expire a status.
	const now = performance.now();
	earlyStatuses.set(id, { status, at: now });
	for (const [oldest, { at }] of earlyStatuses) {
		const isStale =
			now - at >= EARLY_STATUS_KEPT_MS ||
			earlyStatuses.size > MAX_EARLY_STATUSES;
		if (!isStale) break;
		earlyStatuses.delete(oldest);
	}
}

function takeEarlyStatus(id: string): JobStatus | undefined {
	const kept = earlyStatuses.get(id);
	earlyStatuses.delete(id);
	if (kept === undefined) return undefined;
	return performance.now() - kept.at < EARLY_STATUS_KEPT_MS
		? kept.status
		: undefined;
}

export function recordSentJob(
	type: ProductJobType,
	job: Pick<Job, 'id' | 'status'>,
	skus: string[],
): void {
	const now = Date.now();
	const early = takeEarlyStatus(job.id);
	const status =
		early !== undefined && progress(early) > progress(job.status)
			? early
			: job.status;
	const hasEnded = isJobFinal(status);
	// Only the allowance outlives an image job, and an AI job's figure waits for the next billing read.
	if (hasEnded && type === 'image.process') return;

	withSent((sent) => [
		...sent.filter(({ id }) => id !== job.id),
		{
			id: job.id,
			type,
			skus,
			startedAt: status === 'QUEUED' ? null : now,
			finishedAt: hasEnded ? now : null,
		},
	]);
}

export function forgetSentJob(id: string): void {
	withSent((sent) => sent.filter((job) => job.id !== id));
}

export function noteJobStatus(id: string, status: JobStatus): void {
	const now = Date.now();
	withSent((sent) =>
		sent.flatMap((job): SentJob[] => {
			if (job.id !== id || job.finishedAt !== null) return [job];
			if (isJobFinal(status)) {
				return job.type === 'image.process'
					? []
					: [{ ...job, finishedAt: now }];
			}
			return status === 'RUNNING' && job.startedAt === null
				? [{ ...job, startedAt: now }]
				: [job];
		}),
	);
}

export function noteProductJobEvent(event: JobUpdatedEvent): void {
	const isRecorded = getProductBatches().sent.some(
		(job) => job.id === event.id,
	);
	if (isRecorded) noteJobStatus(event.id, event.status);
	else if (event.type === undefined || isBatchJobType(event.type)) {
		rememberEarlyStatus(event.id, event.status);
	}
}

// The first moment a billing read that began then shows the job's products as used.
function countedFrom(job: SentJob): number | null {
	const started =
		job.startedAt === null ? null : job.startedAt + ALLOWANCE_TAKEN_WITHIN_MS;
	if (job.finishedAt === null) return started;
	return started === null ? job.finishedAt : Math.min(started, job.finishedAt);
}

// Relay counts a job's products only once a worker starts it, so until a billing read shows them.
export function aiProductsOnHold(
	batches: ProductBatches,
	billingReadAt: number | undefined,
): number {
	return batches.sent
		.filter((job) => {
			if (job.type !== PRODUCT_ACTION_LIMITS.enrich.type) return false;
			const from = countedFrom(job);
			return (
				from === null || billingReadAt === undefined || billingReadAt < from
			);
		})
		.reduce((sum, job) => sum + job.skus.length, 0);
}

export function forgetSettledJobs(billingReadAt: number): void {
	withSent((sent) =>
		sent.filter((job) => {
			const from = countedFrom(job);
			return job.finishedAt === null || from === null || billingReadAt < from;
		}),
	);
}

export const unfinishedJobs = (
	batches: ProductBatches,
	type: ProductJobType,
): SentJob[] =>
	batches.sent.filter((job) => job.type === type && job.finishedAt === null);

export function sendContextFor(
	batches: ProductBatches,
	action: ProductAction,
	aiProductsLeft: number | null,
): SendContext {
	const { type } = PRODUCT_ACTION_LIMITS[action];
	const unfinished = unfinishedJobs(batches, type);
	return {
		aiProductsLeft,
		kept: batches.kept[type],
		onTheirWay: new Set(unfinished.flatMap((job) => job.skus)),
		unfinishedJobs: unfinished.length,
	};
}

export function forgetProductBatches(): void {
	earlyStatuses.clear();
	commit(NONE);
}

// Another account's SKUs and keys mean nothing to this one, and must not be seen by it.
export function claimProductBatches(viewerId: string): void {
	const current = getProductBatches();
	if (current.owner === viewerId) return;
	commit({ ...(current.owner === null ? current : NONE), owner: viewerId });
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function useProductBatches(): ProductBatches {
	return useSyncExternalStore(subscribe, getProductBatches, () => NONE);
}

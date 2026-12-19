'use client';

import { useSyncExternalStore } from 'react';

import { isJobFinal, type Job, type JobUpdatedEvent } from '@/entities/job';

import { isRecord, isUuid } from '@/shared/lib';

import type { ProductJobType } from '../config';
import type { Batch } from '../lib';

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

export const PRODUCT_JOB_TYPES: readonly ProductJobType[] = [
	'ai.enrich',
	'image.process',
];

// A worker takes the allowance moments after it starts a job; a billing read this long after includes it.
const ALLOWANCE_TAKEN_WITHIN_MS = 10_000;

// Per tab: a reload must still replay an unanswered batch's key and count the jobs this tab started.
const keptKey = (type: ProductJobType): string =>
	`relay.product-batches.${type}`;
const SENT_KEY = 'relay.product-batches.sent';
const OWNER_KEY = 'relay.product-batches.owner';

const NONE: ProductBatches = {
	owner: null,
	kept: { 'ai.enrich': [], 'image.process': [] },
	sent: [],
};

let state: ProductBatches | null = null;
const listeners = new Set<() => void>();
// Out right now: the answer, not a reading of Relay's jobs, settles these.
const sending = new Set<string>();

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

const isSentJob = (value: unknown): value is SentJob =>
	isRecord(value) &&
	typeof value.id === 'string' &&
	isUuid(value.id) &&
	PRODUCT_JOB_TYPES.some((type) => type === value.type) &&
	isSkuList(value.skus) &&
	(value.startedAt === null || isTime(value.startedAt)) &&
	(value.finishedAt === null || isTime(value.finishedAt));

function read(key: string): unknown {
	try {
		return JSON.parse(window.sessionStorage.getItem(key) ?? 'null');
	} catch {
		return null;
	}
}

const readList = <T>(
	key: string,
	isItem: (value: unknown) => value is T,
): T[] => {
	const stored = read(key);
	return Array.isArray(stored) ? stored.filter(isItem) : [];
};

function write(key: string, value: unknown): void {
	try {
		const isEmpty =
			value === null || (Array.isArray(value) && value.length === 0);
		if (isEmpty) window.sessionStorage.removeItem(key);
		else window.sessionStorage.setItem(key, JSON.stringify(value));
	} catch {
		// Private mode or a full quota: the list then lives in this page's memory alone.
	}
}

function load(): ProductBatches {
	const owner = read(OWNER_KEY);
	return {
		owner: typeof owner === 'string' ? owner : null,
		kept: {
			'ai.enrich': readList(keptKey('ai.enrich'), isKeptBatch),
			'image.process': readList(keptKey('image.process'), isKeptBatch),
		},
		sent: readList(SENT_KEY, isSentJob),
	};
}

export function getProductBatches(): ProductBatches {
	state ??= load();
	return state;
}

function commit(next: ProductBatches): void {
	state = next;
	write(OWNER_KEY, next.owner);
	for (const type of PRODUCT_JOB_TYPES) write(keptKey(type), next.kept[type]);
	write(SENT_KEY, next.sent);
	for (const listener of listeners) listener();
}

function withKept(
	type: ProductJobType,
	change: (kept: readonly KeptBatch[]) => readonly KeptBatch[],
): void {
	const current = getProductBatches();
	const kept = change(current.kept[type]);
	if (
		kept.length === current.kept[type].length &&
		kept.every((batch, at) => batch === current.kept[type][at])
	) {
		return;
	}
	commit({ ...current, kept: { ...current.kept, [type]: kept } });
}

function withSent(change: (sent: readonly SentJob[]) => SentJob[]): void {
	const current = getProductBatches();
	const sent = change(current.sent);
	if (
		sent.length === current.sent.length &&
		sent.every((job, at) => job === current.sent[at])
	) {
		return;
	}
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

export function recordSentJob(
	type: ProductJobType,
	job: Pick<Job, 'id' | 'status'>,
	skus: string[],
): void {
	const now = Date.now();
	const hasEnded = isJobFinal(job.status);
	// Only the allowance outlives an image job, and an AI job's figure waits for the next billing read.
	if (hasEnded && type === 'image.process') return;

	withSent((sent) => [
		...sent.filter(({ id }) => id !== job.id),
		{
			id: job.id,
			type,
			skus,
			startedAt: job.status === 'QUEUED' ? null : now,
			finishedAt: hasEnded ? now : null,
		},
	]);
}

export function forgetSentJob(id: string): void {
	withSent((sent) => sent.filter((job) => job.id !== id));
}

export function noteJobStatus(id: string, status: Job['status']): void {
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
	noteJobStatus(event.id, event.status);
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
			if (job.type !== 'ai.enrich') return false;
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

export function skusOnTheirWay(
	batches: ProductBatches,
	type: ProductJobType,
): Set<string> {
	return new Set(
		batches.sent
			.filter((job) => job.type === type && job.finishedAt === null)
			.flatMap((job) => job.skus),
	);
}

export function forgetProductBatches(): void {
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

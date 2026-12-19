'use client';

import { useSyncExternalStore } from 'react';
import type { ThunkDispatch, UnknownAction } from '@reduxjs/toolkit';

import { isJobFinal, jobApi, type JobUpdatedEvent } from '@/entities/job';

import { getRelayError } from '@/shared/api';
import { API_ERROR_CODES } from '@/shared/config';
import { isRecord, isUuid } from '@/shared/lib';

import type { ProductJobType } from '../config';
import type { Batch } from '../lib';

export type SentJob = {
	id: string;
	type: ProductJobType;
	skus: string[];
	finishedAt: number | null;
};

export type ProductBatches = {
	kept: Readonly<Record<ProductJobType, readonly Batch[]>>;
	sent: readonly SentJob[];
};

const PRODUCT_JOB_TYPES: readonly ProductJobType[] = [
	'ai.enrich',
	'image.process',
];

// Per tab: a reload must still replay an unanswered batch's key and count the jobs this tab started.
const keptKey = (type: ProductJobType): string =>
	`relay.product-batches.${type}`;
const SENT_KEY = 'relay.product-batches.sent';

const NONE: ProductBatches = {
	kept: { 'ai.enrich': [], 'image.process': [] },
	sent: [],
};

let state: ProductBatches | null = null;
const listeners = new Set<() => void>();

const isSkuList = (value: unknown): value is string[] =>
	Array.isArray(value) &&
	value.length > 0 &&
	value.every((sku) => typeof sku === 'string');

const isBatch = (value: unknown): value is Batch =>
	isRecord(value) &&
	typeof value.key === 'string' &&
	isUuid(value.key) &&
	isSkuList(value.skus);

const isSentJob = (value: unknown): value is SentJob =>
	isRecord(value) &&
	typeof value.id === 'string' &&
	isUuid(value.id) &&
	PRODUCT_JOB_TYPES.some((type) => type === value.type) &&
	isSkuList(value.skus) &&
	(value.finishedAt === null || typeof value.finishedAt === 'number');

function readList<T>(key: string, isItem: (value: unknown) => value is T): T[] {
	try {
		const stored: unknown = JSON.parse(
			window.sessionStorage.getItem(key) ?? '[]',
		);
		return Array.isArray(stored) ? stored.filter(isItem) : [];
	} catch {
		return [];
	}
}

function writeList(key: string, list: readonly unknown[]): void {
	try {
		if (list.length === 0) window.sessionStorage.removeItem(key);
		else window.sessionStorage.setItem(key, JSON.stringify(list));
	} catch {
		// Private mode or a full quota: the list then lives in this page's memory alone.
	}
}

function load(): ProductBatches {
	return {
		kept: {
			'ai.enrich': readList(keptKey('ai.enrich'), isBatch),
			'image.process': readList(keptKey('image.process'), isBatch),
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
	for (const type of PRODUCT_JOB_TYPES)
		writeList(keptKey(type), next.kept[type]);
	writeList(SENT_KEY, next.sent);
	for (const listener of listeners) listener();
}

function withKept(
	type: ProductJobType,
	change: (kept: readonly Batch[]) => readonly Batch[],
): void {
	const current = getProductBatches();
	commit({
		...current,
		kept: { ...current.kept, [type]: change(current.kept[type]) },
	});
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

export function keepBatch(type: ProductJobType, batch: Batch): void {
	withKept(type, (kept) => [
		...kept.filter(({ key }) => key !== batch.key),
		batch,
	]);
}

export function forgetBatch(type: ProductJobType, key: string): void {
	withKept(type, (kept) => kept.filter((batch) => batch.key !== key));
}

export function recordSentJob(
	type: ProductJobType,
	id: string,
	skus: string[],
): void {
	withSent((sent) => [
		...sent.filter((job) => job.id !== id),
		{ id, type, skus, finishedAt: null },
	]);
}

function markFinished(id: string, at: number): void {
	withSent((sent) =>
		sent.flatMap((job): SentJob[] => {
			if (job.id !== id || job.finishedAt !== null) return [job];
			// Only the allowance outlives an image job, and an AI job's figure waits for the next billing read.
			return job.type === 'image.process' ? [] : [{ ...job, finishedAt: at }];
		}),
	);
}

export function noteProductJobEvent(event: JobUpdatedEvent): void {
	if (isJobFinal(event.status)) markFinished(event.id, Date.now());
}

export function forgetSettledJobs(billingFetchedAt: number): void {
	withSent((sent) =>
		sent.filter(
			(job) => job.finishedAt === null || job.finishedAt >= billingFetchedAt,
		),
	);
}

export function forgetProductBatches(): void {
	commit(NONE);
}

type JobDispatch = ThunkDispatch<unknown, unknown, UnknownAction>;

// The socket says nothing of what finished while it was down, or before this page loaded.
export async function recheckSentProductJobs(
	dispatch: JobDispatch,
): Promise<void> {
	const unfinished = getProductBatches().sent.filter(
		(job) => job.finishedAt === null,
	);
	await Promise.all(
		unfinished.map(async ({ id }) => {
			const { data, error } = await dispatch(
				jobApi.endpoints.getJob.initiate(id, {
					subscribe: false,
					forceRefetch: true,
				}),
			);
			if (data !== undefined && isJobFinal(data.status)) {
				markFinished(id, Date.now());
			} else if (
				error !== undefined &&
				getRelayError(error).code === API_ERROR_CODES.JOB_NOT_FOUND
			) {
				withSent((sent) => sent.filter((job) => job.id !== id));
			}
		}),
	);
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function useProductBatches(): ProductBatches {
	return useSyncExternalStore(subscribe, getProductBatches, () => NONE);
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

// Relay counts a job's products only when a worker starts it, and the figure is re-read after it ends.
export function aiProductsOnHold(
	batches: ProductBatches,
	billingFetchedAt: number | undefined,
): number {
	return batches.sent
		.filter(
			(job) =>
				job.type === 'ai.enrich' &&
				(job.finishedAt === null ||
					billingFetchedAt === undefined ||
					job.finishedAt >= billingFetchedAt),
		)
		.reduce((sum, job) => sum + job.skus.length, 0);
}

import type { SubmitJobRequest } from '@/entities/job';

import { isRecord, isUuid } from '@/shared/lib';

export type KeptIntent = { request: SubmitJobRequest; key: string };

type TestJobType = SubmitJobRequest['type'];

// Per tab and per card: a reload after an unanswered submit must still send that submit's key.
const storageKey = (type: TestJobType): string =>
	`relay.test-job-intent.${type}`;

const isKeptIntent = (value: unknown, type: TestJobType): value is KeptIntent =>
	isRecord(value) &&
	typeof value.key === 'string' &&
	isUuid(value.key) &&
	isRecord(value.request) &&
	value.request.type === type;

export function readKeptIntent(type: TestJobType): KeptIntent | null {
	try {
		const stored: unknown = JSON.parse(
			window.sessionStorage.getItem(storageKey(type)) ?? 'null',
		);
		return isKeptIntent(stored, type) ? stored : null;
	} catch {
		return null;
	}
}

export function keepIntent(intent: KeptIntent): void {
	try {
		window.sessionStorage.setItem(
			storageKey(intent.request.type),
			JSON.stringify(intent),
		);
	} catch {
		// Private mode or a full quota: the key then lives in this page's memory alone.
	}
}

export function forgetIntent(type: TestJobType): void {
	try {
		window.sessionStorage.removeItem(storageKey(type));
	} catch {
		// Nothing could be kept either.
	}
}

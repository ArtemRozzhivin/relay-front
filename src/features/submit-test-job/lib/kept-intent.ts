import type { SubmitJobRequest } from '@/entities/job';

import {
	isRecord,
	isUuid,
	readSessionJson,
	writeSessionJson,
} from '@/shared/lib';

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
	const stored = readSessionJson(storageKey(type));
	return isKeptIntent(stored, type) ? stored : null;
}

export function keepIntent(intent: KeptIntent): void {
	writeSessionJson(storageKey(intent.request.type), intent);
}

export function forgetIntent(type: TestJobType): void {
	writeSessionJson(storageKey(type), null);
}

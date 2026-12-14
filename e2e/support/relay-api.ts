import {
	type APIRequestContext,
	type APIResponse,
	expect,
	request,
} from '@playwright/test';
import { randomUUID } from 'node:crypto';

import type { ApiKeyScope, CreatedApiKey } from '@/entities/api-key';
import type { Job, JobStatus, SubmitJobRequest } from '@/entities/job';

import type { Page } from '@/shared/types';

import { API_URL } from './env';

export type Credentials = { email: string; password: string };

export type SubmitJob = Extract<SubmitJobRequest, { type: 'MOCK' | 'CHARGE' }>;

// Not the app's FINAL_JOB_STATUSES: a value import would load the entity and its env check.
const FINAL_STATUSES = [
	'SUCCEEDED',
	'DEAD_LETTERED',
	'CANCELLED',
] as const satisfies readonly JobStatus[];

export const newCredentials = (): Credentials => ({
	email: `e2e-${randomUUID()}@example.com`,
	password: `E2e-${randomUUID()}`,
});

async function dataOf<T>(response: APIResponse): Promise<T> {
	const body: unknown = await response.json().catch(() => null);
	if (response.status() === 429) {
		throw new Error(
			`${response.url()} answered 429: the API still has rate limits on. ` +
				'Restart it with RATE_LIMITS=false to run the e2e suite (README → End-to-end tests).',
		);
	}
	if (!response.ok()) {
		throw new Error(
			`${response.url()} answered ${response.status()}: ${JSON.stringify(body)}`,
		);
	}
	return (body as { data: T }).data;
}

export async function registerAccount(
	credentials: Credentials = newCredentials(),
): Promise<Credentials> {
	const api = await request.newContext({ baseURL: API_URL });
	try {
		await dataOf(
			await api.post('/auth/register', {
				data: credentials,
				failOnStatusCode: false,
			}),
		);
		return credentials;
	} finally {
		await api.dispose();
	}
}

export class RelayClient {
	private constructor(private readonly api: APIRequestContext) {}

	static async signIn({ email, password }: Credentials): Promise<RelayClient> {
		const anonymous = await request.newContext({ baseURL: API_URL });
		let accessToken: string;
		try {
			({ accessToken } = await dataOf<{ accessToken: string }>(
				await anonymous.post('/auth/login', {
					data: { email, password },
					failOnStatusCode: false,
				}),
			));
		} finally {
			await anonymous.dispose();
		}
		return RelayClient.withToken(accessToken);
	}

	static async withToken(token: string): Promise<RelayClient> {
		return new RelayClient(
			await request.newContext({
				baseURL: API_URL,
				extraHTTPHeaders: { Authorization: `Bearer ${token}` },
			}),
		);
	}

	get raw(): APIRequestContext {
		return this.api;
	}

	async submitJob(job: SubmitJob, idempotencyKey = randomUUID()): Promise<Job> {
		return dataOf<Job>(
			await this.api.post('/jobs', {
				data: job,
				headers: { 'Idempotency-Key': idempotencyKey },
				failOnStatusCode: false,
			}),
		);
	}

	async getJob(id: string): Promise<Job> {
		return dataOf<Job>(
			await this.api.get(`/jobs/${id}`, { failOnStatusCode: false }),
		);
	}

	async listJobs(params: { type?: string; status?: JobStatus } = {}) {
		return dataOf<Page<Job>>(
			await this.api.get('/jobs', { params, failOnStatusCode: false }),
		);
	}

	async waitForJob(
		id: string,
		statuses: readonly JobStatus[] = FINAL_STATUSES,
		timeout = 90_000,
	): Promise<Job> {
		let job: Job | undefined;
		await expect
			.poll(
				async () => {
					job = await this.getJob(id);
					return job.status;
				},
				{ timeout, message: `job ${id} to reach ${statuses.join(' or ')}` },
			)
			.toMatch(new RegExp(`^(${statuses.join('|')})$`));
		return job as Job;
	}

	async failedMockJobs(
		count: number,
		payload: { durationMs?: number; steps?: number } = {},
	): Promise<Job[]> {
		const jobs = await Promise.all(
			Array.from({ length: count }, () =>
				this.submitJob({
					type: 'MOCK',
					payload: { durationMs: 100, steps: 1, ...payload, failureRate: 1 },
					maxAttempts: 1,
				}),
			),
		);
		return Promise.all(
			jobs.map(({ id }) => this.waitForJob(id, ['DEAD_LETTERED'])),
		);
	}

	async createApiKey(
		name: string,
		scopes: readonly ApiKeyScope[] = ['read', 'write'],
	): Promise<CreatedApiKey> {
		return dataOf<CreatedApiKey>(
			await this.api.post('/api-keys', {
				data: { name, scopes },
				failOnStatusCode: false,
			}),
		);
	}

	async dispose(): Promise<void> {
		await this.api.dispose();
	}
}

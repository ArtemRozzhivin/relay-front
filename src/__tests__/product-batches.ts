import { http } from 'msw';

import {
	BATCH_JOB_TYPES,
	type ProductJobType,
} from '@/features/process-products/config';
import {
	getProductBatches,
	startSending,
	stopSending,
} from '@/features/process-products/model/product-batches';

import type { Product } from '@/entities/product';

import { apiUrl, ok, page, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import {
	fakeUuid,
	job,
	product,
	productEnrichment,
	productImage,
	submittedJob,
} from './fixtures';

export type SentJobRequest = {
	type: string;
	skus: string[];
	key: string | null;
};

export type JobAnswer = (
	sent: SentJobRequest,
	index: number,
) => Response | Promise<Response>;

export const acceptJob: JobAnswer = ({ type, skus: asked }) =>
	ok(submittedJob({ type: type as 'ai.enrich', payload: { skus: asked } }), {
		status: 202,
	});

const isBatchJobType = (type: string | null): type is ProductJobType =>
	BATCH_JOB_TYPES.some((known) => known === type);

// Relay's list of a product job type shows each job this tab recorded and hasn't seen end, as
// still unfinished; any other GET /jobs falls through to the handlers before it.
export function serveRecordedJobs(): void {
	server.use(
		http.get(`${apiUrl}${API_ROUTES.JOBS.LIST}`, ({ request }) => {
			const type = new URL(request.url).searchParams.get('type');
			if (!isBatchJobType(type)) return undefined;
			const listed = getProductBatches()
				.sent.filter((sent) => sent.type === type && sent.finishedAt === null)
				.map((sent) =>
					job({
						id: sent.id,
						type,
						status: sent.startedAt === null ? 'QUEUED' : 'RUNNING',
					}),
				);
			return ok(page(listed.reverse()));
		}),
	);
}

// Each POST /jobs is recorded, in order, and answered by `answer`; Relay lists what it accepted.
export function serveJobs(answer: JobAnswer = acceptJob): SentJobRequest[] {
	const sent: SentJobRequest[] = [];
	serveRecordedJobs();
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.CREATE}`, async ({ request }) => {
			const body = (await request.json()) as {
				type: string;
				payload: { skus: string[] };
			};
			const entry = {
				type: body.type,
				skus: body.payload.skus,
				key: request.headers.get('Idempotency-Key'),
			};
			sent.push(entry);
			return answer(entry, sent.length - 1);
		}),
	);
	return sent;
}

export const skus = (count: number): string[] =>
	Array.from({ length: count }, (_, index) => `SKU-${index + 1}`);

// Neither enriched nor with its image yet: both actions have work to do.
export const todo = (sku: string): Product =>
	product({
		sku,
		name: `Product ${sku}`,
		imageUrl: `https://shop.example/${sku}.jpg`,
		image: productImage('PENDING'),
		enrichment: productEnrichment('PENDING'),
	});

// A batch whose answer was lost: its key is kept for a replay.
export function keepLost(type: ProductJobType, batchSkus: string[]): string {
	const key = fakeUuid();
	startSending(type, { skus: batchSkus, key });
	stopSending(type, key, { keep: true });
	return key;
}

import { http } from 'msw';

import type { ProductJobType } from '@/features/process-products/config';
import {
	startSending,
	stopSending,
} from '@/features/process-products/model/product-batches';

import type { Product } from '@/entities/product';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import {
	fakeUuid,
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

// Each POST /jobs is recorded, in order, and answered by `answer`.
export function serveJobs(answer: JobAnswer = acceptJob): SentJobRequest[] {
	const sent: SentJobRequest[] = [];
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

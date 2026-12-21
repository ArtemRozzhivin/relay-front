import type { JobType } from '@/entities/job';

export const PRODUCT_ACTIONS = ['enrich', 'images'] as const;

export type ProductAction = (typeof PRODUCT_ACTIONS)[number];

export type ProductJobType = Extract<JobType, 'ai.enrich' | 'image.process'>;

type ActionLimits = {
	type: ProductJobType;
	batchSize: number;
	maxBatches: number;
};

// Relay's own limits: SKUs one job takes, and how many jobs of the type may be unfinished at once.
export const PRODUCT_ACTION_LIMITS = {
	enrich: { type: 'ai.enrich', batchSize: 20, maxBatches: 10 },
	images: { type: 'image.process', batchSize: 50, maxBatches: 50 },
} as const satisfies Record<ProductAction, ActionLimits>;

export const BATCH_JOB_TYPES: readonly ProductJobType[] = PRODUCT_ACTIONS.map(
	(action) => PRODUCT_ACTION_LIMITS[action].type,
);

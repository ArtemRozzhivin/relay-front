export type NumberRange = {
	min: number;
	max: number;
};

export const TEST_JOB_LIMITS = {
	durationMs: { min: 0, max: 60_000 },
	steps: { min: 1, max: 100 },
	failureRate: { min: 0, max: 1 },
	maxAttempts: { min: 1, max: 20 },
	amountCents: { min: 1, max: Number.MAX_SAFE_INTEGER },
	delayMs: { min: 0, max: 60_000 },
} as const satisfies Record<string, NumberRange>;

export const REFERENCE_MAX_LENGTH = 200;

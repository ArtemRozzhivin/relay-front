import type { SubmitJobRequest } from '@/entities/job';

// Requests are built field by field in one order, so equal JSON means an equal body.
export function isSameRequest(
	previous: SubmitJobRequest | null,
	next: SubmitJobRequest,
): boolean {
	return previous !== null && JSON.stringify(previous) === JSON.stringify(next);
}

import { isJobFinal, type Job } from '@/entities/job';

export type CancelOutcome =
	'cancelled' | 'finished' | 'committed' | 'finishing' | 'stopping';

export function hasSafePoint(job: Job): boolean {
	switch (job.type) {
		case 'import.csv':
		case 'image.process':
			return true;
		case 'MOCK':
			return job.payload.steps > 1;
		default:
			return false;
	}
}

export function cancelOutcome(answer: Job): CancelOutcome {
	if (answer.status === 'CANCELLED') return 'cancelled';
	if (isJobFinal(answer.status)) return 'finished';
	if (answer.effectCommitted) return 'committed';
	if (answer.status === 'RUNNING' && !hasSafePoint(answer)) return 'finishing';
	return 'stopping';
}

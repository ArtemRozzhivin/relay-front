import type { Job } from '@/entities/job';

export type ImportCounts = {
	imported: number;
	invalid: number;
};

export function importFileName(job: Job): string | null {
	if (job.type !== 'import.csv') return null;

	const name = job.payload.key.split('/').at(-1);
	return name ? name : null;
}

export function importCounts(job: Job): ImportCounts | null {
	if (job.type !== 'import.csv' || job.result === null) return null;

	return { imported: job.result.imported, invalid: job.result.invalid };
}

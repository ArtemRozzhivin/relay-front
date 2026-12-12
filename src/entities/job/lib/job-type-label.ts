import { JOB_TYPE_LABELS } from '../config/job-labels';
import type { JobType } from '../model/job-type';

export function isKnownJobType(type: JobType): boolean {
	return Object.hasOwn(JOB_TYPE_LABELS, type);
}

export function jobTypeLabel(type: JobType): string {
	// A type the API adds after this build has no label yet, so it shows as the API names it.
	return isKnownJobType(type) ? JOB_TYPE_LABELS[type] : String(type);
}

// A label that already names a job ("Mock job") takes no second "job".
export function jobTypeNoun(type: JobType): string {
	const label = jobTypeLabel(type);
	return /\bjob$/i.test(label) ? label : `${label} job`;
}

import { TEST_JOB_TYPES_ENABLED } from '@/shared/config';

import { JOB_TYPES, type JobType } from './job-type';

const TEST_JOB_TYPES: readonly JobType[] = ['MOCK', 'CHARGE'];

const PRODUCT_JOB_TYPES: readonly JobType[] = JOB_TYPES.filter(
	(type) => !TEST_JOB_TYPES.includes(type),
);

export function pickableJobTypes(): readonly JobType[] {
	return TEST_JOB_TYPES_ENABLED ? JOB_TYPES : PRODUCT_JOB_TYPES;
}

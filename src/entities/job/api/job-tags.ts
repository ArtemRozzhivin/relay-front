import type { TagDescription } from '@reduxjs/toolkit/query';

import { type ApiTagType, LIST_TAG_ID } from '@/shared/api';

export type JobTag = TagDescription<ApiTagType>;

export const JOB_LIST_TAG = {
	type: 'Job',
	id: LIST_TAG_ID,
} as const satisfies JobTag;

// Apart from the job lists: most status changes neither add a dead letter nor take one away.
export const DEAD_LETTERS_TAG = {
	type: 'Job',
	id: 'DEAD_LETTERS',
} as const satisfies JobTag;

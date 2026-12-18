import type { JobUpdatedEvent } from '@/entities/job/@x/pipeline';

import { type InvalidationTag, LIST_TAG_ID } from '@/shared/api';

// Only a pipeline's own jobs move its counts, status or summary; an event that names none moves no row.
export function refreshPipelineListOnJobEvent(
	event: JobUpdatedEvent,
): InvalidationTag[] {
	return typeof event.pipelineId === 'string'
		? [{ type: 'Pipeline', id: LIST_TAG_ID }]
		: [];
}

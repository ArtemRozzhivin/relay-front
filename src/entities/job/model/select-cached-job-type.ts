import { jobApi } from '../api/job';
import type { JobType } from './job-type';
import {
	type JobCacheState,
	selectLoadedJobLists,
} from './select-loaded-job-list-pages';

export function selectCachedJobType(
	state: JobCacheState,
	id: string,
): JobType | undefined {
	const details = jobApi.endpoints.getJob.select(id)(state).data;
	if (details !== undefined) return details.type;

	for (const list of selectLoadedJobLists(state)) {
		for (const { items } of list.pages) {
			const row = items.find((item) => item.id === id);
			if (row !== undefined) return row.type;
		}
	}

	return undefined;
}

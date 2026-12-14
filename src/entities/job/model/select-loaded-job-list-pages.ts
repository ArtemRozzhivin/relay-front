import type { InfiniteData } from '@reduxjs/toolkit/query';

import type { Page } from '@/shared/types';

import { jobApi } from '../api/job';
import type { Job } from './job';

export type JobCacheState = Parameters<
	typeof jobApi.util.selectCachedArgsForQuery
>[0];

export type LoadedJobList = {
	pages: readonly Page<Job>[];
	patch: (
		recipe: (draft: InfiniteData<Page<Job>, string | null>) => void,
	) => ReturnType<typeof jobApi.util.updateQueryData>;
};

function selectJobLists(state: JobCacheState): LoadedJobList[] {
	return jobApi.util
		.selectCachedArgsForQuery(state, 'getJobs')
		.map((args): LoadedJobList => ({
			pages: jobApi.endpoints.getJobs.select(args)(state).data?.pages ?? [],
			patch: (recipe) => jobApi.util.updateQueryData('getJobs', args, recipe),
		}));
}

function selectDeadLetterLists(state: JobCacheState): LoadedJobList[] {
	return jobApi.util
		.selectCachedArgsForQuery(state, 'getDeadLetters')
		.map((args): LoadedJobList => ({
			pages:
				jobApi.endpoints.getDeadLetters.select(args)(state).data?.pages ?? [],
			patch: (recipe) =>
				jobApi.util.updateQueryData('getDeadLetters', args, recipe),
		}));
}

export function selectLoadedJobLists(state: JobCacheState): LoadedJobList[] {
	return [...selectJobLists(state), ...selectDeadLetterLists(state)];
}

const loadedPages = (lists: LoadedJobList[]): number =>
	lists.reduce((pages, list) => pages + list.pages.length, 0);

export function selectLoadedJobListPages(state: JobCacheState): number {
	return loadedPages(selectJobLists(state));
}

export function selectLoadedDeadLetterPages(state: JobCacheState): number {
	return loadedPages(selectDeadLetterLists(state));
}

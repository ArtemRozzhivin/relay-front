import {
	QueryStatus,
	type TypedMutationOnQueryStarted,
	type TypedQueryOnQueryStarted,
} from '@reduxjs/toolkit/query';

import {
	api,
	type baseQuery,
	isTagSubscribed,
	realtimeCounts,
	reconnectedSince,
} from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';
import { compactParams } from '@/shared/lib';
import type { Page } from '@/shared/types';

import { lacksJobTimes, mergeJobAnswer } from '../lib/job-event-fields';
import { isNewerJobCopy } from '../lib/newest-job';
import type { CancelJobResponse } from '../model/cancel-job';
import {
	earlyEventMayBeLost,
	earlyEventsMark,
	withEarlyJobEvent,
} from '../model/early-job-events';
import type {
	GetDeadLettersParams,
	GetDeadLettersResponse,
} from '../model/get-dead-letters';
import type {
	ErrorReportLink,
	GetErrorReportResponse,
} from '../model/get-error-report';
import type { GetJobResponse } from '../model/get-job';
import type { GetJobsParams, GetJobsResponse } from '../model/get-jobs';
import type { Job } from '../model/job';
import { isJobFinal } from '../model/job-status';
import type {
	RetryDeadLettersFilter,
	RetryDeadLettersRequest,
	RetryDeadLettersResponse,
	RetryDeadLettersResult,
} from '../model/retry-dead-letters';
import type { RetryJobArgs, RetryJobResponse } from '../model/retry-job';
import type {
	SubmitJobArgs,
	SubmitJobResponse,
	SubmittedJob,
} from '../model/submit-job';
import { DEAD_LETTERS_TAG, JOB_LIST_TAG, type JobTag } from './job-tags';

const NO_TAGS: readonly JobTag[] = [];

function jobListAndPipelineTags(job: Job | undefined): readonly JobTag[] {
	if (!job) return NO_TAGS;
	return job.pipelineId === null
		? [JOB_LIST_TAG]
		: [JOB_LIST_TAG, { type: 'Pipeline', id: job.pipelineId }];
}

// Relay retries only a dead letter, so a retry that worked always takes one away.
function retriedJobTags(job: Job | undefined): readonly JobTag[] {
	return job ? [...jobListAndPipelineTags(job), DEAD_LETTERS_TAG] : NO_TAGS;
}

function withoutReplayed(answer: Job | SubmittedJob): Job {
	if (!('replayed' in answer)) return answer;
	const { replayed: _replayed, ...job } = answer;
	return job as Job;
}

const upsertAnsweredJob: TypedMutationOnQueryStarted<
	Job,
	unknown,
	typeof baseQuery,
	'api'
> = async (_arg, { dispatch, getState, queryFulfilled }) => {
	const sentAt = realtimeCounts();
	const recordAtSend = earlyEventsMark();
	let answer: Job;
	try {
		({ data: answer } = await queryFulfilled);
	} catch {
		return;
	}

	const answered = withoutReplayed(answer);
	const entry = jobApi.endpoints.getJob.select(answered.id)(getState());
	const cached = entry.data;
	// A socket event can land before the answer: the newer copy wins, as for events.
	const newest =
		cached && !isNewerJobCopy(answered, cached) ? cached : answered;
	const job = withEarlyJobEvent(newest);
	if (job === cached) return;

	// The upsert keeps that read's requestId, so its older answer would replace this copy.
	const readOut = entry.status === QueryStatus.pending;
	await dispatch(jobApi.util.upsertQueryData('getJob', job.id, job));
	// Missed while the socket was down, or dropped from a record the answer outlasted.
	const eventsMissed =
		!isJobFinal(job.status) &&
		(reconnectedSince(sentAt) || earlyEventMayBeLost(recordAtSend));
	const { status } = jobApi.endpoints.getJob.select(job.id)(getState());
	// A read sent since began after the upsert, and RTK miscounts an initiate it skips.
	if ((readOut || eventsMissed) && status !== QueryStatus.pending) {
		// Its new requestId makes RTK drop the answer of a read that was out before the upsert.
		dispatch(
			jobApi.endpoints.getJob.initiate(job.id, {
				subscribe: false,
				forceRefetch: true,
			}),
		);
	}
};

// Their own answers start no other, so a copy no read can complete costs one read, not a loop.
const timesReads = new Set<string>();

// A status newer than its times lasts until a read: an action's answer took an early event, or RTK
// skipped a refetch while an older read was out.
const readMissingTimes: TypedQueryOnQueryStarted<
	Job,
	string,
	typeof baseQuery,
	'api'
> = async (id, { dispatch, getState, queryFulfilled, requestId }) => {
	const answered = await queryFulfilled.then(
		() => true,
		() => false,
	);
	if (timesReads.delete(requestId) || !answered) return;

	const { data, status } = jobApi.endpoints.getJob.select(id)(getState());
	if (
		data === undefined ||
		!lacksJobTimes(data) ||
		status === QueryStatus.pending ||
		!dispatch(isTagSubscribed({ type: 'Job', id }))
	) {
		return;
	}
	const read = dispatch(
		jobApi.endpoints.getJob.initiate(id, {
			subscribe: false,
			forceRefetch: true,
		}),
	);
	timesReads.add(read.requestId);
};

export const jobApi = api.injectEndpoints({
	endpoints: (build) => ({
		getJobs: build.infiniteQuery<
			Page<Job>,
			Omit<GetJobsParams, 'cursor'>,
			string | null
		>({
			infiniteQueryOptions: {
				initialPageParam: null,
				getNextPageParam: (lastPage) => lastPage.nextCursor,
			},
			query: ({ queryArg, pageParam }) => ({
				url: API_ROUTES.JOBS.LIST,
				method: HTTP_METHODS.GET,
				// compactParams drops the first page's null cursor, which fetchBaseQuery would send as `cursor=null`.
				params: compactParams({ ...queryArg, cursor: pageParam }),
			}),
			transformResponse: (response: GetJobsResponse) => response.data,
			providesTags: [JOB_LIST_TAG],
		}),
		// One page read outside any list on screen: no tags, so no refetch touches it, and not kept.
		getJobsPage: build.query<Page<Job>, GetJobsParams>({
			query: (params) => ({
				url: API_ROUTES.JOBS.LIST,
				method: HTTP_METHODS.GET,
				params: compactParams(params),
			}),
			transformResponse: (response: GetJobsResponse) => response.data,
			keepUnusedDataFor: 0,
		}),
		getJob: build.query<Job, string>({
			query: (id) => ({
				url: API_ROUTES.JOBS.BY_ID(id),
				method: HTTP_METHODS.GET,
			}),
			transformResponse: (response: GetJobResponse) => response.data,
			providesTags: (_job, _error, id) => [{ type: 'Job', id }],
			merge: mergeJobAnswer,
			onQueryStarted: readMissingTimes,
		}),
		submitJob: build.mutation<SubmittedJob, SubmitJobArgs>({
			query: ({ idempotencyKey, ...body }) => ({
				url: API_ROUTES.JOBS.CREATE,
				method: HTTP_METHODS.POST,
				headers: { 'Idempotency-Key': idempotencyKey },
				body,
			}),
			transformResponse: (response: SubmitJobResponse) => response.data,
			invalidatesTags: (job) => (job ? [JOB_LIST_TAG] : NO_TAGS),
			onQueryStarted: upsertAnsweredJob,
		}),
		cancelJob: build.mutation<Job, string>({
			query: (id) => ({
				url: API_ROUTES.JOBS.CANCEL(id),
				method: HTTP_METHODS.POST,
			}),
			transformResponse: (response: CancelJobResponse) => response.data,
			invalidatesTags: jobListAndPipelineTags,
			onQueryStarted: upsertAnsweredJob,
		}),
		retryJob: build.mutation<Job, RetryJobArgs>({
			query: ({ id, from }) => ({
				url: API_ROUTES.JOBS.RETRY(id),
				method: HTTP_METHODS.POST,
				params: compactParams({ from }),
			}),
			transformResponse: (response: RetryJobResponse) => response.data,
			invalidatesTags: retriedJobTags,
			onQueryStarted: upsertAnsweredJob,
		}),
		getDeadLetters: build.infiniteQuery<
			Page<Job>,
			Omit<GetDeadLettersParams, 'cursor'>,
			string | null
		>({
			infiniteQueryOptions: {
				initialPageParam: null,
				getNextPageParam: (lastPage) => lastPage.nextCursor,
			},
			query: ({ queryArg, pageParam }) => ({
				url: API_ROUTES.JOBS.DEAD_LETTERS,
				method: HTTP_METHODS.GET,
				params: compactParams({ ...queryArg, cursor: pageParam }),
			}),
			transformResponse: (response: GetDeadLettersResponse) => response.data,
			providesTags: [DEAD_LETTERS_TAG],
		}),
		retryDeadLetters: build.mutation<
			RetryDeadLettersResult,
			RetryDeadLettersRequest
		>({
			query: (request) => ({
				url: API_ROUTES.JOBS.BULK_RETRY,
				method: HTTP_METHODS.POST,
				body: compactParams(request),
			}),
			transformResponse: (response: RetryDeadLettersResponse) => response.data,
			invalidatesTags: (result, _error, { dryRun }) =>
				result && !dryRun
					? [JOB_LIST_TAG, DEAD_LETTERS_TAG, 'Pipeline']
					: NO_TAGS,
		}),
		// A dry run changes nothing, so it is a query: subscribers to one filter share one POST.
		countDeadLetters: build.query<number, RetryDeadLettersFilter>({
			query: (filter) => ({
				url: API_ROUTES.JOBS.BULK_RETRY,
				method: HTTP_METHODS.POST,
				body: { ...compactParams(filter), dryRun: true },
			}),
			transformResponse: (response: RetryDeadLettersResponse) =>
				response.data.remaining,
			// The route allows 10 calls a minute: a remount within a minute reuses the count.
			keepUnusedDataFor: 60,
		}),
		getErrorReport: build.query<ErrorReportLink, string>({
			query: (id) => ({
				url: API_ROUTES.JOBS.ERROR_REPORT(id),
				method: HTTP_METHODS.GET,
			}),
			transformResponse: (response: GetErrorReportResponse) => response.data,
			// The link expires after 5 minutes, so none outlives the click that asked for it.
			keepUnusedDataFor: 0,
		}),
		// plop:endpoint
	}),
});

export const { useGetJobsInfiniteQuery } = jobApi;
export const { useGetJobQuery } = jobApi;
export const { useSubmitJobMutation } = jobApi;
export const { useCancelJobMutation } = jobApi;
export const { useRetryJobMutation } = jobApi;
export const { useGetDeadLettersInfiniteQuery } = jobApi;
export const { useRetryDeadLettersMutation } = jobApi;
export const { useCountDeadLettersQuery } = jobApi;
export const { useLazyGetErrorReportQuery } = jobApi;
// plop:hook

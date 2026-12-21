import type { ThunkAction, UnknownAction } from '@reduxjs/toolkit';

import { getRelayError } from '@/shared/api';
import type { Page, Result } from '@/shared/types';

import { jobApi } from '../api/job';
import type { GetJobsParams } from './get-jobs';
import type { Job } from './job';

type ReadThunk<T> = ThunkAction<
	Promise<Result<T>>,
	unknown,
	unknown,
	UnknownAction
>;

// Reads for code outside a component: fresh from Relay, and with nothing subscribed to keep them.
const ONCE = { subscribe: false, forceRefetch: true } as const;

export const readJob =
	(id: string): ReadThunk<Job> =>
	async (dispatch) => {
		const { data, error } = await dispatch(
			jobApi.endpoints.getJob.initiate(id, ONCE),
		);
		return data === undefined
			? { ok: false, error: getRelayError(error) }
			: { ok: true, data };
	};

export const readJobsPage =
	(params: GetJobsParams): ReadThunk<Page<Job>> =>
	async (dispatch) => {
		const { data, error } = await dispatch(
			jobApi.endpoints.getJobsPage.initiate(params, ONCE),
		);
		return data === undefined
			? { ok: false, error: getRelayError(error) }
			: { ok: true, data };
	};

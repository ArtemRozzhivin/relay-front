'use client';

import { PLAN_NAMES, useGetBilling } from '@/entities/billing';
import { type GetJobsFilters, useDeadLetters, useJobs } from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { formatCount } from '@/shared/lib';
import type { RelayError } from '@/shared/types';

import {
	aiResetsOn,
	COUNT_LIMIT,
	ofLimit,
	OVERVIEW_COPY as COPY,
	planNote,
} from '../config';
import { cappedCount } from '../lib';

const RUNNING: GetJobsFilters = { status: 'RUNNING' };

export type FigureState = 'loading' | 'shown' | 'missing';

export type FigureTone = 'moving' | 'failed' | 'over';

export type OverviewFigure = {
	key: 'products' | 'aiProducts' | 'running' | 'failed';
	label: string;
	href: string;
	state: FigureState;
	value: string;
	limit: string | null;
	note: string | null;
	hasNote: boolean;
	tone: FigureTone | null;
};

type Source = {
	state: FigureState;
	error: RelayError | null;
	refetch: () => void;
};

type CountList = {
	jobs: readonly unknown[];
	hasMore: boolean;
	isLoading: boolean;
	error: RelayError | null;
	refetch: () => void;
};

function stateOf(hasData: boolean, isLoading: boolean): FigureState {
	if (hasData) return 'shown';
	return isLoading ? 'loading' : 'missing';
}

// An empty page that failed to refresh can't tell "none" from "unknown", so it counts as missing.
function listSource(list: CountList): Source {
	return {
		state: stateOf(
			!list.isLoading && (list.error === null || list.jobs.length > 0),
			list.isLoading,
		),
		error: list.error,
		refetch: list.refetch,
	};
}

function allowance(
	used: number | undefined,
	limit: number | undefined,
): Pick<OverviewFigure, 'value' | 'limit' | 'tone'> {
	if (used === undefined || limit === undefined) {
		return { value: '', limit: null, tone: null };
	}
	return {
		value: formatCount(used),
		limit: ofLimit(formatCount(limit)),
		tone: used > limit ? 'over' : null,
	};
}

export type OverviewFigures = {
	figures: OverviewFigure[];
	isLoading: boolean;
	error: RelayError | null;
	retryAfterSeconds: number | null;
	retry: () => void;
};

export function useOverviewFigures(): OverviewFigures {
	const plan = useGetBilling();
	const running = useJobs(RUNNING, { limit: COUNT_LIMIT });
	const failed = useDeadLetters({}, { limit: COUNT_LIMIT });

	const billing = plan.billing;
	const planSource: Source = {
		state: stateOf(billing !== undefined, plan.isLoading),
		error: plan.error,
		refetch: plan.refetch,
	};
	const runningSource = listSource(running);
	const failedSource = listSource(failed);

	const figures: OverviewFigure[] = [
		{
			key: 'products',
			label: COPY.products,
			href: ROUTING_PATH.PRODUCTS,
			state: planSource.state,
			note: billing ? planNote(PLAN_NAMES[billing.plan]) : null,
			hasNote: true,
			...allowance(billing?.usage.products, billing?.limits.products),
		},
		{
			key: 'aiProducts',
			label: COPY.aiProducts,
			href: ROUTING_PATH.SETTINGS.BILLING,
			state: planSource.state,
			note: billing ? aiResetsOn(billing.usage.aiResetsAt) : null,
			hasNote: true,
			...allowance(
				billing?.usage.aiProducts,
				billing?.limits.aiProductsPerMonth,
			),
		},
		{
			key: 'running',
			label: COPY.running,
			href: `${ROUTING_PATH.JOBS}?status=${RUNNING.status}`,
			state: runningSource.state,
			value: cappedCount(running.jobs.length, running.hasMore),
			limit: null,
			note: null,
			hasNote: false,
			tone: running.jobs.length > 0 ? 'moving' : null,
		},
		{
			key: 'failed',
			label: COPY.failedJobs,
			href: ROUTING_PATH.FAILED_JOBS,
			state: failedSource.state,
			value: cappedCount(failed.jobs.length, failed.hasMore),
			limit: null,
			note: null,
			hasNote: false,
			tone: failed.jobs.length > 0 ? 'failed' : null,
		},
	];

	const missing = [planSource, runningSource, failedSource].filter(
		(source) => source.state === 'missing' && source.error !== null,
	);
	// One Retry asks again for every missing figure, so it waits out the longest wait among them.
	const waits = missing.map((source) => rateLimitWait(source.error) ?? 0);
	const longest = Math.max(0, ...waits);
	const shown = missing[waits.indexOf(longest)] ?? missing[0];

	return {
		figures,
		isLoading: figures.some((figure) => figure.state === 'loading'),
		error: shown?.error ?? null,
		retryAfterSeconds: longest > 0 ? longest : null,
		retry: () => {
			missing.forEach((source) => source.refetch());
		},
	};
}

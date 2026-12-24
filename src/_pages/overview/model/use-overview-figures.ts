'use client';

import { allowanceView, PLAN_NAMES, useGetBilling } from '@/entities/billing';
import {
	type GetJobsFilters,
	useDeadLetterCounts,
	useJobs,
} from '@/entities/job';

import { rateLimitWait } from '@/shared/api';
import { jobsHref, ROUTING_PATH } from '@/shared/config';
import { formatCappedCount, formatCount } from '@/shared/lib';
import type { RelayError } from '@/shared/types';

import {
	aiResetsOn,
	COUNT_LIMIT,
	OVERVIEW_COPY as COPY,
	planNote,
} from '../config';
import { failedJobsNote } from '../lib';

const RUNNING: GetJobsFilters = { status: 'RUNNING' };

export type FigureState = 'loading' | 'shown' | 'missing';

export type FigureTone = 'moving' | 'failed' | 'over';

// Until its note is known, a figure shows a placeholder line (two on a phone, where the note
// wraps), or keeps the room of the longest note it can show.
export type NoteSlot =
	{ placeholder: 'line' | 'phone-lines' } | { room: string };

export type OverviewFigure = {
	key: 'products' | 'aiProducts' | 'running' | 'failed';
	label: string;
	href: string;
	state: FigureState;
	value: string;
	limitText: string | null;
	note: string | null;
	noteSlot: NoteSlot | null;
	tone: FigureTone | null;
};

type Source = {
	state: FigureState;
	error: RelayError | null;
	refetch: () => void;
};

// A figure read once keeps its value through a failed refresh. One never read stays missing while
// it is asked again, so its error row stays mounted rather than being announced anew.
function stateOf(
	hasData: boolean,
	isLoading: boolean,
	error: RelayError | null,
): FigureState {
	if (hasData) return 'shown';
	return isLoading && error === null ? 'loading' : 'missing';
}

function allowance(
	used: number | undefined,
	limit: number | undefined,
): Pick<OverviewFigure, 'value' | 'limitText' | 'tone'> {
	if (used === undefined || limit === undefined) {
		return { value: '', limitText: null, tone: null };
	}
	const view = allowanceView(used, limit);
	return {
		value: view.used,
		limitText: view.ofLimit,
		tone: view.isOver ? 'over' : null,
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
	const failed = useDeadLetterCounts();

	const billing = plan.billing;
	const planSource: Source = {
		state: stateOf(billing !== undefined, plan.isLoading, plan.error),
		error: plan.error,
		refetch: plan.refetch,
	};
	const runningSource: Source = {
		state: stateOf(running.hasData, running.isLoading, running.error),
		error: running.error,
		refetch: running.refetch,
	};
	const failedTotal = failed.counts?.total;
	const failedSource: Source = {
		state: stateOf(failedTotal !== undefined, failed.isLoading, failed.error),
		error: failed.error,
		refetch: failed.refetch,
	};

	const figures: OverviewFigure[] = [
		{
			key: 'products',
			label: COPY.products,
			href: ROUTING_PATH.PRODUCTS,
			state: planSource.state,
			note: billing ? planNote(PLAN_NAMES[billing.plan]) : null,
			noteSlot: { placeholder: 'line' },
			...allowance(billing?.usage.products, billing?.limits.products),
		},
		{
			key: 'aiProducts',
			label: COPY.aiProducts,
			href: ROUTING_PATH.SETTINGS.BILLING,
			state: planSource.state,
			note: billing ? aiResetsOn(billing.usage.aiResetsAt) : null,
			noteSlot: { placeholder: 'phone-lines' },
			...allowance(
				billing?.usage.aiProducts,
				billing?.limits.aiProductsPerMonth,
			),
		},
		{
			key: 'running',
			label: COPY.running,
			href: jobsHref(RUNNING),
			state: runningSource.state,
			value: formatCappedCount(running.jobs.length, running.hasMore),
			limitText: null,
			note: null,
			noteSlot: null,
			tone: running.jobs.length > 0 ? 'moving' : null,
		},
		{
			key: 'failed',
			label: COPY.failedJobs,
			href: ROUTING_PATH.FAILED_JOBS,
			state: failedSource.state,
			value: failedTotal === undefined ? '' : formatCount(failedTotal),
			limitText: null,
			note: failedTotal === undefined ? null : failedJobsNote(failedTotal),
			// The longest of its notes, so the strip is as tall before the count arrives as after.
			noteSlot: { room: COPY.failedJobsNote.other },
			tone: failedTotal !== undefined && failedTotal > 0 ? 'failed' : null,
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

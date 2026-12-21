'use client';

import { useEffect, useMemo, useState } from 'react';

import { type Billing, useGetBilling } from '@/entities/billing';
import type { Product } from '@/entities/product';

import type { RelayError } from '@/shared/types';

import { PRODUCT_ACTION_LIMITS } from '../config';
import { planSend, type SendPlan } from '../lib';
import {
	aiProductsOnHold,
	forgetBatch,
	forgetSettledJobs,
	getProductBatches,
	sendContextFor,
	useProductBatches,
} from './product-batches';
import {
	useIsSettling,
	useSettleProductBatches,
} from './settle-product-batches';

// An import's own AI and image batches would overlap these and spend the allowance unseen.
export type ImportRun = {
	status: 'running' | 'loading' | 'none';
	href: string | null;
	refresh: () => Promise<void>;
};

const AI = PRODUCT_ACTION_LIMITS.enrich.type;

interface UseEnrichPlanOptions {
	open: boolean;
	selected: readonly Product[];
	importStatus: ImportRun['status'];
}

export interface UseEnrichPlanReturn {
	plan: SendPlan;
	// This opening's own reading, once nothing it waits for is still out.
	allowance: Billing | null;
	error: RelayError | null;
	isChecking: boolean;
	isImportRunning: boolean;
	isAllHeld: boolean;
	onHold: number;
	canSend: boolean;
	retry: () => void;
}

export function useEnrichPlan({
	open,
	selected,
	importStatus,
}: UseEnrichPlanOptions): UseEnrichPlanReturn {
	const { billing, requestedAt, isFetching, error, refetch } = useGetBilling();
	const batches = useProductBatches();
	const settle = useSettleProductBatches();
	const isSettling = useIsSettling(AI);
	// From each opening until its own read is out: a figure from before a settling misses what it freed.
	const [isReadDue, setIsReadDue] = useState(open);
	const [wasOpen, setWasOpen] = useState(open);
	if (open !== wasOpen) {
		setWasOpen(open);
		setIsReadDue(open);
	}

	// Usage moves in other tabs and imports too: each opening reads it again, after the settling, so
	// the usage of a lost batch's job that has ended frees its hold.
	useEffect(() => {
		if (!open) return undefined;
		let isLive = true;
		const settling =
			getProductBatches().kept[AI].length > 0
				? settle([AI])
				: Promise.resolve();
		void settling.then(() => {
			// RTK throws on refetching a query whose dialog has gone meanwhile.
			if (!isLive) return;
			refetch();
			setIsReadDue(false);
		});
		return () => {
			isLive = false;
		};
	}, [open, refetch, settle]);

	const isImportRunning = importStatus === 'running';
	const isChecking =
		isReadDue ||
		isFetching ||
		isSettling ||
		importStatus === 'loading' ||
		(billing === undefined && error === null);
	const allowance =
		billing !== undefined && !isChecking && error === null ? billing : null;
	const billingReadAt = allowance === null ? undefined : requestedAt;

	useEffect(() => {
		if (billingReadAt !== undefined) forgetSettledJobs(billingReadAt);
	}, [billingReadAt]);

	const { plan, onHold } = useMemo(() => {
		const sentOnHold = aiProductsOnHold(batches, billingReadAt);
		const aiProductsLeft =
			billing === undefined
				? null
				: billing.limits.aiProductsPerMonth -
					billing.usage.aiProducts -
					sentOnHold;
		const planned = planSend(
			'enrich',
			selected,
			sendContextFor(batches, 'enrich', aiProductsLeft),
		);
		return { plan: planned, onHold: sentOnHold + planned.keptOnHold };
	}, [batches, billing, billingReadAt, selected]);

	useEffect(() => {
		if (!open) return;
		for (const key of plan.settledKeys) forgetBatch(AI, key);
	}, [open, plan.settledKeys]);

	// Usage alone leaves room: it is this tab's own sends, not the month, that hold the rest.
	const isAllHeld =
		allowance !== null &&
		plan.products === 0 &&
		plan.overAllowance > 0 &&
		allowance.usage.aiProducts < allowance.limits.aiProductsPerMonth &&
		onHold > 0;

	return {
		plan,
		allowance,
		error,
		isChecking,
		isImportRunning,
		isAllHeld,
		onHold,
		canSend: plan.products > 0 && allowance !== null && !isImportRunning,
		retry: refetch,
	};
}

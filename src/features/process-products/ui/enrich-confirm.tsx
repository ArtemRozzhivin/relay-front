'use client';

import { type JSX, type RefObject, useEffect } from 'react';

import {
	type Billing,
	PLAN_NAMES,
	PRO_OFFER,
	useGetBilling,
} from '@/entities/billing';
import type { Product } from '@/entities/product';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { formatUtcDate } from '@/shared/lib';
import { Button, ErrorState, Modal, Text, TextLink } from '@/shared/ui';

import {
	allowanceUsed,
	alreadyEnriched,
	alreadyOnTheirWay,
	enrichConfirm,
	enrichOverAllowance,
	enrichTitle,
	enrichUses,
	overBatchCap,
	pastAllowance,
	PROCESS_PRODUCTS_COPY as COPY,
	setAside,
	upgradeOffer,
	waitingForUnanswered,
} from '../config';
import { planSend, type SendPlan } from '../lib';
import {
	aiProductsOnHold,
	forgetSettledJobs,
	skusOnTheirWay,
	useProductBatches,
} from '../model/product-batches';

type EnrichConfirmProps = {
	open: boolean;
	selected: readonly Product[];
	blockedReason: string | null;
	// A send that empties the selection takes the opener away before the dialog has closed.
	returnFocusTo?: RefObject<HTMLElement | null>;
	onClose: () => void;
	onConfirm: (plan: SendPlan) => void;
};

function describeAllowance(plan: SendPlan, billing: Billing): string {
	const planName = PLAN_NAMES[billing.plan];
	const left = plan.aiProductsLeft ?? 0;
	const resetsOn = formatUtcDate(billing.usage.aiResetsAt);
	const jobs = plan.batches.length;

	if (plan.products === 0) {
		return allowanceUsed(billing.limits.aiProductsPerMonth, planName, resetsOn);
	}
	if (plan.overAllowance === 0) {
		return enrichUses(plan.products, jobs, left, planName);
	}
	// With the job cap holding products back too, the allowance alone doesn't explain what is sent.
	return plan.overBatchCap === 0
		? enrichOverAllowance(
				plan.products,
				plan.overAllowance,
				left,
				planName,
				resetsOn,
			)
		: `${enrichUses(plan.products, jobs, left, planName)} ${pastAllowance(plan.overAllowance, resetsOn)}`;
}

export function EnrichConfirm({
	open,
	selected,
	blockedReason,
	returnFocusTo,
	onClose,
	onConfirm,
}: EnrichConfirmProps): JSX.Element {
	const { billing, fetchedAt, isFetching, error, refetch } = useGetBilling();
	const batches = useProductBatches();

	// Usage moves in other tabs and imports too: each opening reads it again.
	useEffect(() => {
		if (open) refetch();
	}, [open, refetch]);

	useEffect(() => {
		if (fetchedAt !== undefined) forgetSettledJobs(fetchedAt);
	}, [fetchedAt]);

	const isChecking = isFetching || (billing === undefined && error === null);
	const hasAllowance = billing !== undefined && !isChecking && error === null;
	const sentOnHold = aiProductsOnHold(batches, fetchedAt);
	const plan = planSend('enrich', selected, {
		aiProductsLeft:
			billing === undefined
				? null
				: billing.limits.aiProductsPerMonth -
					billing.usage.aiProducts -
					sentOnHold,
		kept: batches.kept['ai.enrich'],
		onTheirWay: skusOnTheirWay(batches, 'ai.enrich'),
	});
	const isNothingToDo =
		plan.products === 0 && plan.overAllowance === 0 && plan.overBatchCap === 0;
	const canSend = plan.products > 0 && hasAllowance && blockedReason === null;
	// With billing off nothing can upgrade, so the offer would lead nowhere.
	const canUpgrade =
		hasAllowance &&
		plan.overAllowance > 0 &&
		billing.plan === 'FREE' &&
		billing.billingEnabled;
	const onHold = sentOnHold + plan.keptOnHold;

	let title = enrichTitle(plan.products);
	if (isNothingToDo) title = COPY.nothingToEnrich;
	else if (plan.products === 0) title = COPY.noAllowanceLeft;

	const skipped = [
		plan.unsettled.length > 0
			? waitingForUnanswered(plan.unsettled.length)
			: null,
		plan.onTheirWay.length > 0
			? alreadyOnTheirWay(plan.onTheirWay.length)
			: null,
		plan.alreadyDone.length > 0
			? alreadyEnriched(plan.alreadyDone.length)
			: null,
	].filter((note) => note !== null);

	let description: string = COPY.checkingAllowance;
	if (isNothingToDo) description = skipped.join(' ');
	else if (error !== null && !isChecking) description = COPY.allowanceUnknown;
	else if (hasAllowance) description = describeAllowance(plan, billing);

	const notes = isNothingToDo
		? []
		: [
				blockedReason,
				hasAllowance && onHold > 0 ? setAside(onHold) : null,
				plan.overBatchCap > 0
					? overBatchCap('enrich', plan.overBatchCap)
					: null,
				...skipped,
			].filter((note) => note !== null);

	return (
		<Modal
			open={open}
			onClose={onClose}
			returnFocusTo={returnFocusTo}
			title={title}
			description={description}
			align="left"
			footer={
				<>
					<Button
						type="button"
						variant="outline"
						color="secondary"
						onClick={onClose}
					>
						{plan.products === 0 ? COPY.close : COPY.cancel}
					</Button>
					{plan.products === 0 ? null : (
						<Button
							type="button"
							aria-disabled={!canSend}
							aria-busy={isChecking}
							onClick={() => {
								if (canSend) onConfirm(plan);
							}}
						>
							{enrichConfirm(plan.products)}
						</Button>
					)}
				</>
			}
		>
			{error !== null && !isChecking ? (
				<ErrorState
					title={COPY.allowanceError}
					message={error.message}
					requestId={error.requestId}
					retryAfterSeconds={rateLimitWait(error)}
					onRetry={refetch}
				/>
			) : null}
			{notes.length > 0 || canUpgrade ? (
				<div className="flex flex-col gap-2">
					{notes.map((note) => (
						<Text key={note} variant="secondary">
							{note}
						</Text>
					))}
					{canUpgrade ? (
						<Text>
							<TextLink href={ROUTING_PATH.SETTINGS.BILLING}>
								{upgradeOffer(PRO_OFFER.limits.aiProductsPerMonth)}
							</TextLink>
						</Text>
					) : null}
				</div>
			) : null}
		</Modal>
	);
}

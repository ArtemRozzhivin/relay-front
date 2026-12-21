'use client';

import type { JSX, RefObject } from 'react';

import { type Billing, PLAN_NAMES, PRO_OFFER } from '@/entities/billing';
import type { Product } from '@/entities/product';

import { rateLimitWait } from '@/shared/api';
import { ROUTING_PATH } from '@/shared/config';
import { formatUtcDate } from '@/shared/lib';
import {
	Button,
	ErrorState,
	Modal,
	StatusAnnouncer,
	Text,
	TextLink,
} from '@/shared/ui';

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
import type { SendPlan } from '../lib';
import { type ImportRun, useEnrichPlan } from '../model/use-enrich-plan';

type EnrichConfirmProps = {
	open: boolean;
	selected: readonly Product[];
	importStatus: ImportRun['status'];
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
	importStatus,
	returnFocusTo,
	onClose,
	onConfirm,
}: EnrichConfirmProps): JSX.Element {
	const {
		plan,
		allowance,
		error,
		isChecking,
		isImportRunning,
		isAllHeld,
		onHold,
		canSend,
		retry,
	} = useEnrichPlan({ open, selected, importStatus });

	const isNothingToDo =
		plan.products === 0 && plan.overAllowance === 0 && plan.overBatchCap === 0;
	// This tab's own unfinished jobs fill Relay's places: no allowance figure explains it.
	const isCapFull =
		plan.products === 0 && plan.overAllowance === 0 && plan.overBatchCap > 0;
	// With billing off nothing can upgrade, so the offer would lead nowhere.
	const canUpgrade =
		allowance !== null &&
		plan.overAllowance > 0 &&
		allowance.plan === 'FREE' &&
		allowance.billingEnabled;

	let title = enrichTitle(plan.products);
	if (isNothingToDo) title = COPY.nothingToEnrich;
	else if (isCapFull) title = COPY.capFullTitle;
	else if (isAllHeld) title = COPY.allHeldTitle;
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
	else if (isCapFull) description = overBatchCap('enrich', plan.overBatchCap);
	else if (error !== null && !isChecking) description = COPY.allowanceUnknown;
	else if (isAllHeld) description = COPY.allHeld;
	else if (allowance !== null) description = describeAllowance(plan, allowance);

	const notes = isNothingToDo
		? []
		: [
				isImportRunning ? COPY.importRunning : null,
				allowance !== null && onHold > 0 && !isAllHeld
					? setAside(onHold)
					: null,
				plan.overBatchCap > 0 && !isCapFull
					? overBatchCap('enrich', plan.overBatchCap)
					: null,
				...skipped,
			].filter((note) => note !== null);

	// Focus lands on Close while the check is out, so the plan that follows is read out once it's in.
	const heard = isChecking ? '' : [title, description, ...notes].join(' ');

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
							{isChecking ? COPY.checkingConfirm : enrichConfirm(plan.products)}
						</Button>
					)}
				</>
			}
		>
			<StatusAnnouncer message={heard} />
			{error !== null && !isChecking ? (
				<ErrorState
					title={COPY.allowanceError}
					message={error.message}
					requestId={error.requestId}
					retryAfterSeconds={rateLimitWait(error)}
					onRetry={retry}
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
								{upgradeOffer(
									PLAN_NAMES.PRO,
									PRO_OFFER.limits.aiProductsPerMonth,
								)}
							</TextLink>
						</Text>
					) : null}
				</div>
			) : null}
		</Modal>
	);
}

'use client';

import type { JSX, RefObject } from 'react';

import {
	type Billing,
	PLAN_NAMES,
	PRO_OFFER,
	useGetBilling,
} from '@/entities/billing';
import type { Product } from '@/entities/product';

import { ROUTING_PATH } from '@/shared/config';
import { formatUtcDate } from '@/shared/lib';
import { Button, Modal, Text, TextLink } from '@/shared/ui';

import {
	allowanceUsed,
	alreadyEnriched,
	enrichConfirm,
	enrichOverAllowance,
	enrichTitle,
	enrichUses,
	overBatchCap,
	PROCESS_PRODUCTS_COPY as COPY,
	upgradeOffer,
} from '../config';
import { planSend, type SendPlan } from '../lib';

type EnrichConfirmProps = {
	open: boolean;
	selected: readonly Product[];
	// A send that empties the selection takes the opener away before the dialog has closed.
	returnFocusTo?: RefObject<HTMLElement | null>;
	onClose: () => void;
	onConfirm: (plan: SendPlan) => void;
};

const aiProductsLeft = (billing: Billing): number =>
	Math.max(0, billing.limits.aiProductsPerMonth - billing.usage.aiProducts);

function describe(
	plan: SendPlan,
	billing: Billing | undefined,
	isLoading: boolean,
): string {
	if (isLoading) return COPY.checkingAllowance;
	if (billing === undefined) return COPY.allowanceUnknown;

	const planName = PLAN_NAMES[billing.plan];
	const left = aiProductsLeft(billing);
	const resetsOn = formatUtcDate(billing.usage.aiResetsAt);
	if (plan.skus.length === 0) {
		return allowanceUsed(billing.limits.aiProductsPerMonth, planName, resetsOn);
	}
	return plan.overAllowance > 0
		? enrichOverAllowance(
				plan.skus.length,
				plan.overAllowance,
				left,
				planName,
				resetsOn,
			)
		: enrichUses(plan.skus.length, plan.batchCount, left, planName);
}

export function EnrichConfirm({
	open,
	selected,
	returnFocusTo,
	onClose,
	onConfirm,
}: EnrichConfirmProps): JSX.Element {
	const { billing, isLoading } = useGetBilling();
	const plan = planSend(
		'enrich',
		selected,
		billing === undefined ? null : aiProductsLeft(billing),
	);
	const isNothingToDo = plan.skus.length === 0 && plan.overAllowance === 0;
	const canSend = plan.skus.length > 0 && !isLoading;
	// With billing off nothing can upgrade, so the offer would lead nowhere.
	const canUpgrade =
		plan.overAllowance > 0 &&
		billing?.plan === 'FREE' &&
		billing.billingEnabled;

	let title = enrichTitle(plan.skus.length);
	if (isNothingToDo) title = COPY.nothingToEnrich;
	else if (plan.skus.length === 0) title = COPY.noAllowanceLeft;

	const notes = [
		plan.overBatchCap > 0 ? overBatchCap('enrich', plan.overBatchCap) : null,
		plan.alreadyDone.length > 0 && !isNothingToDo
			? alreadyEnriched(plan.alreadyDone.length)
			: null,
	].filter((note) => note !== null);

	return (
		<Modal
			open={open}
			onClose={onClose}
			returnFocusTo={returnFocusTo}
			title={title}
			description={
				isNothingToDo
					? alreadyEnriched(plan.alreadyDone.length)
					: describe(plan, billing, isLoading)
			}
			align="left"
			footer={
				<>
					<Button
						type="button"
						variant="outline"
						color="secondary"
						onClick={onClose}
					>
						{plan.skus.length === 0 ? COPY.close : COPY.cancel}
					</Button>
					{plan.skus.length === 0 ? null : (
						<Button
							type="button"
							aria-disabled={!canSend}
							aria-busy={isLoading}
							onClick={() => {
								if (canSend) onConfirm(plan);
							}}
						>
							{enrichConfirm(plan.skus.length)}
						</Button>
					)}
				</>
			}
		>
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

'use client';

import type { JSX } from 'react';

import { PRO_OFFER } from '@/entities/billing';

import { Button } from '@/shared/ui';

import { useUpgradePlan } from '../model';

interface UpgradePlanProps {
	onAlreadySubscribed: () => void;
}

export function UpgradePlan({
	onAlreadySubscribed,
}: UpgradePlanProps): JSX.Element {
	const { upgrade, isBusy } = useUpgradePlan(onAlreadySubscribed);

	// aria-disabled, not disabled: focus stays on it while the link is on its way.
	return (
		<Button type="button" aria-disabled={isBusy} onClick={() => void upgrade()}>
			{`Upgrade to Pro — ${PRO_OFFER.price}`}
		</Button>
	);
}

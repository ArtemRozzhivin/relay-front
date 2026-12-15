import type { JSX } from 'react';

import { PRO_OFFER } from '@/entities/billing';

import { Button } from '@/shared/ui';

interface UpgradePlanProps {
	onAlreadySubscribed: () => void;
}

// TODO(generated): POST /billing/checkout and the navigation, per docs/specs/billing.md; its state and side effects go in ../model.
export function UpgradePlan(_props: UpgradePlanProps): JSX.Element {
	return <Button>{`Upgrade to Pro — ${PRO_OFFER.price}`}</Button>;
}

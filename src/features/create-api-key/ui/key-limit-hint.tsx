import type { JSX } from 'react';

import { type Plan, PLAN_NAMES, PRO_OFFER } from '@/entities/billing';

import { ROUTING_PATH } from '@/shared/config';
import { type CountNoun, formatCount, nounFor } from '@/shared/lib';
import { TextLink } from '@/shared/ui';

const API_KEY_NOUN: CountNoun = { one: 'API key', other: 'API keys' };

interface KeyLimitHintProps {
	plan: Plan;
	limit: number;
	canUpgrade: boolean;
}

export function KeyLimitHint({
	plan,
	limit,
	canUpgrade,
}: KeyLimitHintProps): JSX.Element {
	const allows = `Your ${PLAN_NAMES[plan]} plan allows ${formatCount(limit)} ${nounFor(limit, API_KEY_NOUN)}.`;

	if (!canUpgrade) return <>{allows} Revoke one to make another.</>;

	return (
		<>
			{allows} Revoke one, or{' '}
			<TextLink href={ROUTING_PATH.SETTINGS.BILLING}>upgrade</TextLink> for{' '}
			{formatCount(PRO_OFFER.limits.apiKeys)}.
		</>
	);
}

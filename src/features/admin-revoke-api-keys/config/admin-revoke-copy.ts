import { formatCount } from '@/shared/lib';

import type { RevokeTarget } from '../model/revoke-target';

const keys = (count: number): string =>
	`${formatCount(count)} ${count === 1 ? 'key' : 'keys'}`;

export const EVERY_ACCOUNT_PHRASE = 'revoke every key';

const OUTCOME_UNKNOWN_REASON =
	"Relay's answer didn't come through. The list reloads to show where they stand, and the next press counts again before revoking.";

export const ADMIN_REVOKE_COPY = {
	revokeEveryAccount: "Revoke every account's keys…",
	checking: 'Checking…',
	cancel: 'Cancel',
	revoking: 'Revoking…',
	everyAccountBody:
		"Every active key of every account, yours included, stops working on its next request: every script that uses one fails until its owner makes a new key. You can't undo this.",
	phraseLabel: `Type “${EVERY_ACCOUNT_PHRASE}” to confirm`,
	phraseMismatch: `Type “${EVERY_ACCOUNT_PHRASE}” exactly as shown.`,
	recounted:
		'Keys may have changed since the first count, so it was checked again. Check the number, then revoke.',
	nothingEveryAccount: 'No account has an active key.',
	outcomeUnknown: `It isn't known whether these keys were revoked: ${OUTCOME_UNKNOWN_REASON}`,
} as const;

export const revokeAccountLabel = (email: string): string =>
	`Revoke the keys of ${email}…`;

export const confirmTitle = (matched: number): string =>
	`Revoke ${keys(matched)}?`;

export const confirmAction = (matched: number): string =>
	`Revoke ${keys(matched)}`;

export const accountBody = (email: string): string =>
	`Every active key of ${email} stops working on its next request. You can't undo this.`;

export const nothingToRevoke = (target: RevokeTarget): string =>
	target.kind === 'account'
		? `${target.email} has no active keys.`
		: ADMIN_REVOKE_COPY.nothingEveryAccount;

export const outcomeUnknownFor = (target: RevokeTarget): string => {
	const whose =
		target.kind === 'account'
			? `the keys of ${target.email}`
			: "every account's keys";
	return `It isn't known whether ${whose} were revoked: ${OUTCOME_UNKNOWN_REASON}`;
};

export const doneMessage = (
	target: RevokeTarget,
	revoked: number,
	counted: number,
): string => {
	const whose =
		target.kind === 'account' ? `of ${target.email}` : 'across every account';
	const changed =
		revoked === counted
			? ''
			: ` The check counted ${formatCount(counted)}: keys changed in between.`;
	return `Revoked ${keys(revoked)} ${whose}.${changed}`;
};

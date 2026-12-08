import type { RevokeAdminApiKeysRequest } from '@/entities/api-key';

export type RevokeTarget =
	{ kind: 'account'; email: string } | { kind: 'every-account' };

export function revokeTargetKey(target: RevokeTarget): string {
	return target.kind === 'account'
		? `account:${target.email}`
		: 'every-account';
}

// Only the every-account target leaves `email` out: an account's email is sent even when empty, so the API refuses it.
export function toRevokeRequest(
	target: RevokeTarget,
	dryRun: boolean,
): RevokeAdminApiKeysRequest {
	return target.kind === 'account'
		? { email: target.email, dryRun }
		: { dryRun };
}

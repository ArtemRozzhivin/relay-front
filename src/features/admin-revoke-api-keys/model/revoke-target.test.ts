import { describe, expect, it } from 'vitest';

import { isEveryAccountPhrase } from './admin-revoke-api-keys.schema';
import { revokeTargetKey, toRevokeRequest } from './revoke-target';

describe('toRevokeRequest', () => {
	it('WHEN the target is one account THEN the body carries its email and the dry-run flag', () => {
		expect(
			toRevokeRequest({ kind: 'account', email: 'bob@example.com' }, true),
		).toStrictEqual({ email: 'bob@example.com', dryRun: true });
	});

	it('WHEN the target is every account THEN the body has no email key at all', () => {
		expect(toRevokeRequest({ kind: 'every-account' }, false)).toStrictEqual({
			dryRun: false,
		});
	});

	it('WHEN an account target has an empty email THEN it is kept, so the API refuses it rather than revoking every account', () => {
		expect(
			toRevokeRequest({ kind: 'account', email: '' }, false),
		).toStrictEqual({ email: '', dryRun: false });
	});
});

describe('revokeTargetKey', () => {
	it('WHEN two targets differ THEN so do their keys, and an empty email is not every account', () => {
		const keys = [
			revokeTargetKey({ kind: 'account', email: 'bob@example.com' }),
			revokeTargetKey({ kind: 'account', email: 'alice@example.com' }),
			revokeTargetKey({ kind: 'account', email: '' }),
			revokeTargetKey({ kind: 'every-account' }),
		];

		expect(new Set(keys).size).toBe(keys.length);
	});
});

describe('isEveryAccountPhrase', () => {
	it.each([
		['revoke every key', true],
		['  revoke every key  ', true],
		['Revoke every key', false],
		['revoke every', false],
		['revoke every keys', false],
		['', false],
	])('WHEN %j is typed THEN it matches: %s', (typed, matches) => {
		expect(isEveryAccountPhrase(typed)).toBe(matches);
	});
});

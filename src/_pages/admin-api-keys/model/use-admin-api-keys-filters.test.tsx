import { act, waitFor } from '@testing-library/react';
import type { OnUrlUpdateFunction } from 'nuqs/adapters/testing';
import { describe, expect, it, vi } from 'vitest';

import { renderHookWithProviders } from '@/__tests__/test-utils';

import { useAdminApiKeysFilters } from './use-admin-api-keys-filters';

function renderFilters(searchParams: string) {
	const onUrlUpdate = vi.fn<OnUrlUpdateFunction>();
	const view = renderHookWithProviders(() => useAdminApiKeysFilters(), {
		searchParams,
		onUrlUpdate,
	});
	const lastUrl = () => onUrlUpdate.mock.lastCall?.[0].searchParams.toString();
	return { ...view, lastUrl };
}

describe('useAdminApiKeysFilters', () => {
	it('WHEN the URL holds a valid email and a known status THEN both filter the list, and the revoke is for that account', () => {
		const { result } = renderFilters('?email=Bob@Example.com&status=active');

		expect(result.current.filters).toStrictEqual({
			email: 'bob@example.com',
			status: 'active',
		});
		expect(result.current.revokeTarget).toStrictEqual({
			kind: 'account',
			email: 'bob@example.com',
		});
		expect(result.current.emailError).toBeNull();
		expect(result.current.hasFilters).toBe(true);
	});

	it('WHEN the URL holds no email THEN the revoke is for every account', () => {
		const { result } = renderFilters('?status=revoked');

		expect(result.current.filters).toStrictEqual({
			email: undefined,
			status: 'revoked',
		});
		expect(result.current.revokeTarget).toStrictEqual({
			kind: 'every-account',
		});
	});

	it('WHEN the URL email is not a whole address THEN it is not sent and no revoke target exists', () => {
		const { result } = renderFilters('?email=bob&status=expired');

		expect(result.current.filters).toStrictEqual({
			email: undefined,
			status: undefined,
		});
		expect(result.current.emailError).toBe('Enter a valid email address.');
		expect(result.current.emailInput).toBe('bob');
		expect(result.current.revokeTarget).toBeNull();
		expect(result.current.hasFilters).toBe(true);
	});

	it('WHEN the URL email is blank THEN it counts as no email', () => {
		const { result } = renderFilters('?email=%20');

		expect(result.current.filters.email).toBeUndefined();
		expect(result.current.emailError).toBeNull();
		expect(result.current.revokeTarget).toStrictEqual({
			kind: 'every-account',
		});
	});

	it('WHEN an email is set and the filters cleared THEN the URL follows', async () => {
		const { result, lastUrl } = renderFilters('?status=active');

		await act(async () => {
			result.current.setEmail('bob@example.com');
		});
		await waitFor(() =>
			expect(lastUrl()).toBe('status=active&email=bob%40example.com'),
		);

		await act(async () => {
			result.current.clearFilters();
		});
		await waitFor(() => expect(lastUrl()).toBe(''));
		expect(result.current.revokeTarget).toStrictEqual({
			kind: 'every-account',
		});
	});
});

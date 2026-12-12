import { afterEach, describe, expect, it, vi } from 'vitest';

import { fakeAccessToken } from '@/__tests__/fixtures';

import {
	clearAccessToken,
	getAccessToken,
	getAccessTokenLifetimeMs,
	getSessionGeneration,
	setAccessToken,
	subscribeAccessToken,
} from './access-token';

const IAT = 1_796_000_000;
const ACCESS_TOKEN = fakeAccessToken({ iat: IAT, exp: IAT + 900 });

afterEach(() => {
	clearAccessToken();
});

describe('the access-token holder', () => {
	it('WHEN nothing was set THEN every reader answers null', () => {
		expect(getAccessToken()).toBeNull();
		expect(getAccessTokenLifetimeMs()).toBeNull();
	});

	it('WHEN a token is set THEN it is held with its lifetime (exp − iat)', () => {
		setAccessToken(ACCESS_TOKEN);

		expect(getAccessToken()).toBe(ACCESS_TOKEN);
		expect(getAccessTokenLifetimeMs()).toBe(900_000);
	});

	it("WHEN the token's claims can't be read THEN the token is held and its lifetime is null", () => {
		setAccessToken('not-a-jwt');

		expect(getAccessToken()).toBe('not-a-jwt');
		expect(getAccessTokenLifetimeMs()).toBeNull();
	});

	it('WHEN cleared THEN the token is gone', () => {
		setAccessToken(ACCESS_TOKEN);

		clearAccessToken();

		expect(getAccessToken()).toBeNull();
		expect(getAccessTokenLifetimeMs()).toBeNull();
	});

	it('WHEN set to an empty string THEN the holder is cleared', () => {
		setAccessToken(ACCESS_TOKEN);

		setAccessToken('');

		expect(getAccessToken()).toBeNull();
	});
});

describe('getSessionGeneration', () => {
	it('WHEN a token replaces a held one, as a refresh does THEN the generation stays', () => {
		setAccessToken(ACCESS_TOKEN);
		const before = getSessionGeneration();

		setAccessToken(fakeAccessToken({ iat: IAT + 60, exp: IAT + 960 }));

		expect(getSessionGeneration()).toBe(before);
	});

	it('WHEN a token arrives after the holder was cleared, as a sign-in does THEN the generation moves on', () => {
		setAccessToken(ACCESS_TOKEN);
		const before = getSessionGeneration();

		clearAccessToken();
		expect(getSessionGeneration()).toBe(before);
		setAccessToken(fakeAccessToken({ iat: IAT + 60, exp: IAT + 960 }));

		expect(getSessionGeneration()).toBe(before + 1);
	});

	it("WHEN a refresh brings another account's token THEN the generation moves on", () => {
		setAccessToken(ACCESS_TOKEN);
		const before = getSessionGeneration();

		setAccessToken(
			fakeAccessToken({ sub: 'another-user', iat: IAT + 60, exp: IAT + 960 }),
		);

		expect(getSessionGeneration()).toBe(before + 1);
	});
});

describe('subscribeAccessToken', () => {
	it('WHEN the token changes THEN each subscriber hears the new token, then null on clear', () => {
		const listener = vi.fn();
		const unsubscribe = subscribeAccessToken(listener);

		setAccessToken(ACCESS_TOKEN);
		clearAccessToken();
		unsubscribe();

		expect(listener.mock.calls).toStrictEqual([[ACCESS_TOKEN], [null]]);
	});

	it('WHEN the same token is set again, or an empty holder cleared THEN nobody is called', () => {
		setAccessToken(ACCESS_TOKEN);
		const listener = vi.fn();
		const unsubscribe = subscribeAccessToken(listener);

		setAccessToken(ACCESS_TOKEN);
		clearAccessToken();
		clearAccessToken();
		unsubscribe();

		expect(listener.mock.calls).toStrictEqual([[null]]);
	});

	it('WHEN unsubscribed THEN the listener is no longer called', () => {
		const listener = vi.fn();
		subscribeAccessToken(listener)();

		setAccessToken(ACCESS_TOKEN);

		expect(listener).not.toHaveBeenCalled();
	});

	it('WHEN a listener throws THEN the others still hear the token, the setter returns, and the error is rethrown on its own', () => {
		const failure = new Error('listener bug');
		const deferred: VoidFunction[] = [];
		const queueSpy = vi
			.spyOn(globalThis, 'queueMicrotask')
			.mockImplementation((callback) => {
				deferred.push(callback);
			});
		const after = vi.fn();
		const unsubscribeBroken = subscribeAccessToken(() => {
			throw failure;
		});
		const unsubscribeAfter = subscribeAccessToken(after);

		expect(() => setAccessToken(ACCESS_TOKEN)).not.toThrow();
		queueSpy.mockRestore();
		unsubscribeBroken();
		unsubscribeAfter();

		expect(after).toHaveBeenCalledWith(ACCESS_TOKEN);
		expect(deferred).toHaveLength(1);
		expect(() => deferred[0]()).toThrow(failure);
	});
});

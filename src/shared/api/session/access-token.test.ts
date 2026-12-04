import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	clearAccessToken,
	getAccessToken,
	getAccessTokenExp,
	getAccessTokenLifetimeMs,
	setAccessToken,
	subscribeAccessToken,
} from './access-token';

const base64Url = (value: object): string =>
	btoa(JSON.stringify(value))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');

const jwt = (payload: object): string =>
	`${base64Url({ alg: 'HS256', typ: 'JWT' })}.${base64Url(payload)}.signature`;

const IAT = 1_796_000_000;
const ACCESS_TOKEN = jwt({
	sub: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
	email: 'seller@example.com',
	role: 'USER',
	iat: IAT,
	exp: IAT + 900,
});

afterEach(() => {
	clearAccessToken();
});

describe('the access-token holder', () => {
	it('WHEN nothing was set THEN every reader answers null', () => {
		expect(getAccessToken()).toBeNull();
		expect(getAccessTokenExp()).toBeNull();
		expect(getAccessTokenLifetimeMs()).toBeNull();
	});

	it('WHEN a token is set THEN it is held with its exp and its lifetime (exp − iat)', () => {
		setAccessToken(ACCESS_TOKEN);

		expect(getAccessToken()).toBe(ACCESS_TOKEN);
		expect(getAccessTokenExp()).toBe(IAT + 900);
		expect(getAccessTokenLifetimeMs()).toBe(900_000);
	});

	it("WHEN the token's claims can't be read THEN the token is held and exp and lifetime are null", () => {
		setAccessToken('not-a-jwt');

		expect(getAccessToken()).toBe('not-a-jwt');
		expect(getAccessTokenExp()).toBeNull();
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

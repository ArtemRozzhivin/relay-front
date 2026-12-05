// @vitest-environment node
// Node's BroadcastChannel delivers between channel objects of one process as
// a browser does between tabs: a raw `new BroadcastChannel('relay-auth')`
// stands in for another tab.
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	broadcastSignedOut,
	resetSessionChannelForTests,
	subscribeSignedOutBroadcast,
} from './session-channel';

const settle = () => new Promise<void>((done) => setTimeout(done, 20));

const otherTabs: BroadcastChannel[] = [];

function openOtherTab(): BroadcastChannel {
	const tab = new BroadcastChannel('relay-auth');
	otherTabs.push(tab);
	return tab;
}

afterEach(() => {
	resetSessionChannelForTests();
	for (const tab of otherTabs.splice(0)) tab.close();
	vi.unstubAllGlobals();
});

describe('broadcastSignedOut', () => {
	it("WHEN this tab signs out THEN another tab hears { type: 'signed-out' } on 'relay-auth'", async () => {
		const otherTab = openOtherTab();
		const heard: unknown[] = [];
		otherTab.addEventListener('message', (event) => heard.push(event.data));

		broadcastSignedOut();

		await vi.waitFor(() =>
			expect(heard).toStrictEqual([{ type: 'signed-out' }]),
		);
	});

	it("WHEN this tab broadcasts THEN its own subscriber doesn't hear it", async () => {
		const otherTab = openOtherTab();
		let otherTabHeard = false;
		otherTab.addEventListener('message', () => {
			otherTabHeard = true;
		});
		const listener = vi.fn();
		subscribeSignedOutBroadcast(listener);

		broadcastSignedOut();
		await vi.waitFor(() => expect(otherTabHeard).toBe(true));
		await settle();

		expect(listener).not.toHaveBeenCalled();
	});
});

describe('subscribeSignedOutBroadcast', () => {
	it("WHEN another tab posts { type: 'signed-out' } THEN the listener is called", async () => {
		const listener = vi.fn();
		subscribeSignedOutBroadcast(listener);

		openOtherTab().postMessage({ type: 'signed-out' });

		await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
		expect(listener).toHaveBeenCalledWith();
	});

	it('WHEN another tab posts anything else THEN it is ignored', async () => {
		const listener = vi.fn();
		subscribeSignedOutBroadcast(listener);
		const otherTab = openOtherTab();

		otherTab.postMessage('signed-out');
		otherTab.postMessage(null);
		otherTab.postMessage({ type: 'token', accessToken: 'a.b.c' });
		otherTab.postMessage({ type: 'signed-in' });
		// Messages from one sender arrive in order: once this one is heard, the
		// ones before it were seen and ignored.
		otherTab.postMessage({ type: 'signed-out' });

		await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
		await settle();
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('WHEN unsubscribed THEN the listener is no longer called', async () => {
		const stale = vi.fn();
		const live = vi.fn();
		const unsubscribe = subscribeSignedOutBroadcast(stale);
		subscribeSignedOutBroadcast(live);

		unsubscribe();
		openOtherTab().postMessage({ type: 'signed-out' });

		await vi.waitFor(() => expect(live).toHaveBeenCalledTimes(1));
		expect(stale).not.toHaveBeenCalled();
	});
});

describe('without BroadcastChannel', () => {
	it('WHEN the browser lacks it THEN posting and subscribing do nothing and never throw', () => {
		vi.stubGlobal('BroadcastChannel', undefined);
		const listener = vi.fn();

		expect(() => broadcastSignedOut()).not.toThrow();
		const unsubscribe = subscribeSignedOutBroadcast(listener);

		expect(() => unsubscribe()).not.toThrow();
		expect(listener).not.toHaveBeenCalled();
	});

	it('WHEN the constructor throws THEN posting and subscribing still do nothing', () => {
		vi.stubGlobal(
			'BroadcastChannel',
			class {
				constructor() {
					throw new DOMException('blocked', 'SecurityError');
				}
			},
		);

		expect(() => broadcastSignedOut()).not.toThrow();
		expect(() => subscribeSignedOutBroadcast(vi.fn())()).not.toThrow();
	});
});

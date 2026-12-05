/** The one message tabs send each other (L8: no token is ever broadcast). */
export type SessionBroadcast = { type: 'signed-out' };

const CHANNEL_NAME = 'relay-auth';
const SIGNED_OUT: SessionBroadcast = { type: 'signed-out' };

const noop = (): void => undefined;

// One channel per tab, for posting and listening alike: a BroadcastChannel
// never hears its own messages, but another one of the same name in the same
// tab would, and the tab would then sign itself out "elsewhere".
let channel: BroadcastChannel | null = null;

function openChannel(): BroadcastChannel | null {
	if (channel) return channel;
	// Feature-detected on every call: without it, other tabs learn at their
	// next refresh instead (`docs/specs/session.md` → Failure & edge cases).
	if (typeof BroadcastChannel === 'undefined') return null;

	try {
		channel = new BroadcastChannel(CHANNEL_NAME);
	} catch {
		return null;
	}
	return channel;
}

function isSignedOut(data: unknown): boolean {
	return (
		typeof data === 'object' &&
		data !== null &&
		(data as { type?: unknown }).type === SIGNED_OUT.type
	);
}

/**
 * Tells every other tab of this browser that the user signed out here: the
 * last step of sign-out (`docs/specs/session.md` §7, SESSION-09). This tab
 * doesn't hear it. Does nothing without `BroadcastChannel`, and never throws:
 * sign-out completes whatever the broadcast does.
 */
export function broadcastSignedOut(): void {
	try {
		openChannel()?.postMessage(SIGNED_OUT);
	} catch {
		// A tab that misses it learns at its next refresh, as without the API.
	}
}

/**
 * Calls `listener` each time another tab broadcasts `{ type: 'signed-out' }`
 * on `BroadcastChannel('relay-auth')`; every other message is ignored. The
 * session gate answers it with `sessionEnded({ reason: 'signed-out-elsewhere' })`
 * (`docs/specs/session.md` §8).
 *
 * @param listener - Called with no arguments, once per message.
 * @returns A function that unsubscribes. Without `BroadcastChannel` the
 *   listener is never called and the function does nothing.
 */
export function subscribeSignedOutBroadcast(listener: () => void): () => void {
	const target = openChannel();
	if (!target) return noop;

	const onMessage = (event: MessageEvent<unknown>) => {
		if (isSignedOut(event.data)) listener();
	};

	target.addEventListener('message', onMessage);
	return () => {
		target.removeEventListener('message', onMessage);
	};
}

/**
 * Closes and forgets this tab's channel, so a test starts without the last
 * one's listeners. Test-only: called through `resetSessionStateForTests()`.
 */
export function resetSessionChannelForTests(): void {
	channel?.close();
	channel = null;
}

export type SessionBroadcast = { type: 'signed-out' };

const CHANNEL_NAME = 'relay-auth';
const SIGNED_OUT: SessionBroadcast = { type: 'signed-out' };

const noop = (): void => undefined;

// One channel per tab: a second one of the same name would hear this tab's own sign-out.
let channel: BroadcastChannel | null = null;

function openChannel(): BroadcastChannel | null {
	if (channel) return channel;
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

export function broadcastSignedOut(): void {
	try {
		openChannel()?.postMessage(SIGNED_OUT);
	} catch {
		// A tab that misses it learns at its next refresh.
	}
}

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

export function resetSessionChannelForTests(): void {
	channel?.close();
	channel = null;
}

import { io } from 'socket.io-client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { clearAccessToken, setAccessToken } from '../session';
import { createRelaySocket, type RelaySocket } from './create-relay-socket';

vi.mock('socket.io-client', () => ({
	io: vi.fn(() => ({ connected: false })),
}));

type AuthOption = (cb: (data: object) => void) => void;

/** The `auth` function the last `io(…)` call received. */
function lastAuth(): AuthOption {
	const options = vi.mocked(io).mock.lastCall?.[1];
	if (typeof options?.auth !== 'function') {
		throw new Error('io() was not given an auth function');
	}
	return options.auth as AuthOption;
}

/** What one handshake would send: calls `auth` the way socket.io-client does. */
function handshakeAuth(auth: AuthOption): object {
	const cb = vi.fn();
	auth(cb);
	expect(cb).toHaveBeenCalledTimes(1);
	return cb.mock.calls[0][0];
}

afterEach(() => {
	vi.mocked(io).mockClear();
	clearAccessToken();
});

describe('createRelaySocket', () => {
	it("WHEN created THEN it opens the API's /events namespace with autoConnect off and the defaults otherwise", () => {
		const socket = createRelaySocket();

		expect(io).toHaveBeenCalledTimes(1);
		// No `path`, `transports` or `withCredentials`: an exact match proves
		// they stay socket.io's defaults (RT-01).
		expect(io).toHaveBeenCalledWith('http://localhost:3000/events', {
			auth: expect.any(Function),
			autoConnect: false,
		});
		expect(socket).toBe(vi.mocked(io).mock.results[0].value);
	});

	it('WHEN a handshake runs THEN auth sends the token held at that moment, without Bearer', () => {
		setAccessToken('first-token');
		createRelaySocket();
		const auth = lastAuth();

		expect(handshakeAuth(auth)).toEqual({ token: 'first-token' });
	});

	it('WHEN the token changes after the socket was created THEN the next handshake (a reconnect) sends the new one', () => {
		setAccessToken('first-token');
		createRelaySocket();
		const auth = lastAuth();
		expect(handshakeAuth(auth)).toEqual({ token: 'first-token' });

		setAccessToken('refreshed-token');

		expect(handshakeAuth(auth)).toEqual({ token: 'refreshed-token' });
	});

	it('WHEN no token is held THEN auth sends a null token (the API refuses it as unauthorized)', () => {
		createRelaySocket();

		expect(handshakeAuth(lastAuth())).toEqual({ token: null });
	});

	it('WHEN called again (a new sign-in) THEN it asks io for another socket', () => {
		createRelaySocket();
		createRelaySocket();

		expect(io).toHaveBeenCalledTimes(2);
	});

	it('WHEN code calls socket.emit THEN it does not type-check: the client sends nothing (RT-16)', () => {
		// Type-level only: `tsc` fails if `emit` ever accepts an event.
		const neverRuns = (socket: RelaySocket) => {
			// @ts-expect-error -- the emit map is empty.
			socket.emit('join', 'room');
		};

		expect(neverRuns).toBeTypeOf('function');
	});
});

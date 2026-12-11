import { describe, expect, it, vi } from 'vitest';

import { API_ROUTES } from '@/shared/config';

import {
	fakeSockets,
	io,
	lastFakeSocket,
} from '@/__tests__/mocks/socket-io-client';

import { apiUrl } from '../msw';
import { setAccessToken } from '../session';
import { createRelaySocket, type RelaySocket } from './create-relay-socket';

vi.mock('socket.io-client', () => import('@/__tests__/mocks/socket-io-client'));

describe('createRelaySocket', () => {
	it("WHEN created THEN it opens the API's /events namespace with autoConnect off and the defaults otherwise", () => {
		const socket = createRelaySocket();

		expect(io).toHaveBeenCalledTimes(1);
		expect(socket).toBe(lastFakeSocket());
		expect(lastFakeSocket().io.uri).toBe(apiUrl);
		expect(lastFakeSocket().nsp).toBe(API_ROUTES.SOCKET.NAMESPACE);
		expect(lastFakeSocket().io.opts).toStrictEqual({
			auth: expect.any(Function),
			autoConnect: false,
		});
		expect(lastFakeSocket().active).toBe(false);
	});

	it('WHEN a handshake runs THEN auth sends the token held at that moment, without Bearer', () => {
		setAccessToken('first-token');
		createRelaySocket().connect();

		lastFakeSocket().simulateConnect();

		expect(lastFakeSocket().handshakes).toStrictEqual([
			{ token: 'first-token' },
		]);
	});

	it('WHEN the token changes after the socket was created THEN the next handshake (a reconnect) sends the new one', () => {
		setAccessToken('first-token');
		createRelaySocket().connect();
		const socket = lastFakeSocket();
		socket.simulateConnect();

		setAccessToken('refreshed-token');
		socket.simulateDisconnect('transport close');
		socket.simulateConnect();

		expect(socket.handshakes).toStrictEqual([
			{ token: 'first-token' },
			{ token: 'refreshed-token' },
		]);
	});

	it('WHEN no token is held THEN auth sends a null token (the API refuses it as unauthorized)', () => {
		createRelaySocket().connect();

		lastFakeSocket().simulateConnect();

		expect(lastFakeSocket().handshakes).toStrictEqual([{ token: null }]);
	});

	it('WHEN called again (a new sign-in) THEN it asks io for another socket', () => {
		const first = createRelaySocket();
		const second = createRelaySocket();

		expect(fakeSockets()).toStrictEqual([first, second]);
		expect(second).not.toBe(first);
	});

	it('WHEN code calls socket.emit THEN it does not type-check: the client sends nothing (RT-16)', () => {
		const neverRuns = (socket: RelaySocket) => {
			// @ts-expect-error -- the emit map is empty.
			socket.emit('join', 'room');
		};

		expect(neverRuns).toBeTypeOf('function');
	});
});

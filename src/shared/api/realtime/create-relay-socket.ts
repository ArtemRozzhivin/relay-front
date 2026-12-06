import { io, type Socket } from 'socket.io-client';

import { API_ROUTES, getPublicApiBaseUrl } from '@/shared/config';

import { getAccessToken } from '../session';

export type RelaySocketEvents = Record<string, (...args: never[]) => void>;

export type RelaySocket<
	ServerEvents extends RelaySocketEvents = RelaySocketEvents,
> = Socket<ServerEvents, Record<never, never>>;

export function createRelaySocket<
	ServerEvents extends RelaySocketEvents = RelaySocketEvents,
>(): RelaySocket<ServerEvents> {
	return io(getPublicApiBaseUrl() + API_ROUTES.SOCKET.NAMESPACE, {
		// A function, so each reconnect's handshake sends the current token, not an expired one.
		auth: (cb) => cb({ token: getAccessToken() }),
		autoConnect: false,
	});
}

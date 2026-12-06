// Types only: a runtime import of socket.io-client would resolve to this mock.
import type { ManagerOptions, SocketOptions } from 'socket.io-client';
import { vi } from 'vitest';

type Listener = (...args: never[]) => void;

type IoOptions = Partial<ManagerOptions & SocketOptions>;

type AuthOption =
	Record<string, unknown> | ((callback: (data: object) => void) => void);

export class FakeEmitter {
	private readonly listenersByEvent = new Map<string, Listener[]>();

	on(event: string, listener: Listener): this {
		const current = this.listenersByEvent.get(event) ?? [];
		this.listenersByEvent.set(event, [...current, listener]);
		return this;
	}

	once(event: string, listener: Listener): this {
		const wrapper = ((...args: never[]) => {
			this.off(event, wrapper);
			listener(...args);
		}) as Listener & { original?: Listener };
		wrapper.original = listener;
		return this.on(event, wrapper);
	}

	off(event?: string, listener?: Listener): this {
		if (event === undefined) {
			this.listenersByEvent.clear();
			return this;
		}
		if (listener === undefined) {
			this.listenersByEvent.delete(event);
			return this;
		}

		const kept = (this.listenersByEvent.get(event) ?? []).filter(
			(current) =>
				current !== listener &&
				(current as { original?: Listener }).original !== listener,
		);
		if (kept.length > 0) this.listenersByEvent.set(event, kept);
		else this.listenersByEvent.delete(event);
		return this;
	}

	removeListener(event?: string, listener?: Listener): this {
		return this.off(event, listener);
	}

	removeAllListeners(event?: string): this {
		return this.off(event);
	}

	listeners(event: string): Listener[] {
		return [...(this.listenersByEvent.get(event) ?? [])];
	}

	hasListeners(event: string): boolean {
		return this.listeners(event).length > 0;
	}

	eventNames(): string[] {
		return [...this.listenersByEvent.keys()];
	}

	fire(event: string, ...args: unknown[]): void {
		for (const listener of this.listeners(event)) {
			(listener as (...values: unknown[]) => void)(...args);
		}
	}
}

export class FakeManager extends FakeEmitter {
	constructor(
		readonly uri: string,
		readonly opts: IoOptions,
	) {
		super();
	}

	simulateReconnectAttempt(attempt = 1): void {
		this.fire('reconnect_attempt', attempt);
	}

	simulateReconnectError(error: Error = new Error('xhr poll error')): void {
		this.fire('reconnect_error', error);
	}

	simulateReconnectFailed(): void {
		this.fire('reconnect_failed');
	}

	simulateReconnect(attempt = 1): void {
		this.fire('reconnect', attempt);
	}
}

export class FakeSocket extends FakeEmitter {
	readonly io: FakeManager;
	readonly nsp: string;
	auth: AuthOption | undefined;
	id: string | undefined = undefined;
	connected = false;
	readonly handshakes: object[] = [];
	readonly emitted: { event: string; args: unknown[] }[] = [];

	private subscribed = false;

	constructor(uri: string, opts: IoOptions) {
		super();
		const url = new URL(uri);
		this.nsp = url.pathname === '' ? '/' : url.pathname;
		this.io = new FakeManager(url.origin, opts);
		this.auth = opts.auth as AuthOption | undefined;
	}

	get active(): boolean {
		return this.subscribed;
	}

	get disconnected(): boolean {
		return !this.connected;
	}

	readonly connect = vi.fn((): this => {
		this.subscribed = true;
		return this;
	});

	readonly open = this.connect;

	readonly disconnect = vi.fn((): this => {
		const wasConnected = this.connected;
		this.subscribed = false;
		if (wasConnected) this.drop('io client disconnect');
		return this;
	});

	readonly close = this.disconnect;

	emit(event: string, ...args: unknown[]): this {
		this.emitted.push({ event, args });
		return this;
	}

	simulateConnect(id = 'fake-socket-id'): void {
		if (!this.subscribed) {
			throw new Error(
				'FakeSocket: call socket.connect() before simulateConnect()',
			);
		}

		this.handshakes.push(this.runAuth());
		this.id = id;
		this.connected = true;
		this.fire('connect');
	}

	simulateDisconnect(reason = 'transport close'): void {
		if (reason === 'io server disconnect') this.subscribed = false;
		this.drop(reason);
	}

	simulateHandshakeRefused(message = 'unauthorized'): void {
		this.subscribed = false;
		this.connected = false;
		this.fire('connect_error', new Error(message));
	}

	simulateTransportError(message = 'xhr poll error'): void {
		this.fire('connect_error', new Error(message));
	}

	serverEmit(event: string, ...args: unknown[]): void {
		if (!this.connected) {
			throw new Error(
				`FakeSocket: '${event}' sent to a socket that isn't connected`,
			);
		}
		this.fire(event, ...args);
	}

	private drop(reason: string): void {
		this.connected = false;
		this.id = undefined;
		this.fire('disconnect', reason);
	}

	private runAuth(): object {
		if (typeof this.auth !== 'function') return this.auth ?? {};

		let sent: object = {};
		this.auth((data) => {
			sent = data;
		});
		return sent;
	}
}

const sockets: FakeSocket[] = [];

export const io = vi.fn((uri: string, opts: IoOptions = {}): FakeSocket => {
	const socket = new FakeSocket(uri, opts);
	sockets.push(socket);
	if (opts.autoConnect !== false) socket.connect();
	return socket;
});

export { io as connect, io as default };
export { FakeManager as Manager, FakeSocket as Socket };

export function fakeSockets(): readonly FakeSocket[] {
	return [...sockets];
}

export function lastFakeSocket(): FakeSocket {
	const socket = sockets.at(-1);
	if (!socket) throw new Error('io() has not been called');
	return socket;
}

export function resetSocketIoMock(): void {
	sockets.length = 0;
	io.mockClear();
}

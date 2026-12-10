import { expect, type Page, type WebSocketRoute } from '@playwright/test';

import { API_URL } from './env';

const API_HOST = new URL(API_URL).host;

// engine.io's upgrade packet: from it on, the WebSocket carries the connection instead of polling.
const UPGRADE_PACKET = '5';

// By host, not origin: the WebSocket's scheme is ws:, its polling requests' http:.
const isSocketUrl = (url: URL): boolean =>
	url.host === API_HOST && url.pathname.startsWith('/socket.io/');

export type SocketSwitch = {
	block: () => Promise<void>;
	unblock: () => void;
};

export async function controlSocket(page: Page): Promise<SocketSwitch> {
	let blocked = false;
	const upgraded = new Set<WebSocketRoute>();

	await page.routeWebSocket(isSocketUrl, (ws) => {
		if (blocked) {
			void ws.close();
			return;
		}
		const server = ws.connectToServer();
		ws.onMessage((message) => {
			if (message === UPGRADE_PACKET) upgraded.add(ws);
			server.send(message);
		});
	});
	// socket.io starts on HTTP long-polling and falls back to it, so a block has to cover both transports.
	await page.route(isSocketUrl, (route) =>
		blocked ? route.abort() : route.fallback(),
	);

	return {
		async block() {
			// Live shows before the upgrade; a WebSocket closed mid-upgrade leaves polling stalled until the next ping.
			await expect.poll(() => upgraded.size).toBeGreaterThan(0);
			blocked = true;
			await Promise.all([...upgraded].map((ws) => ws.close()));
			upgraded.clear();
		},
		unblock() {
			blocked = false;
		},
	};
}

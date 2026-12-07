import { setupServer } from 'msw/node';

import { handlers } from './handlers';

export const server = setupServer(...handlers);

// onUnhandledRequest: 'error' only fails the fetch, which the code under test may swallow.
const unhandledRequests: string[] = [];

server.events.on('request:unhandled', ({ request }) => {
	unhandledRequests.push(`${request.method} ${request.url}`);
});

export function takeUnhandledRequests(): string[] {
	return unhandledRequests.splice(0);
}

export function assertNoUnhandledRequests(): void {
	const missed = takeUnhandledRequests();
	if (missed.length === 0) return;

	throw new Error(
		`MSW: ${missed.length} request(s) had no handler. Add one with server.use(...):\n` +
			missed.map((request) => `  ${request}`).join('\n'),
	);
}

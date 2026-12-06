import { setupServer } from 'msw/node';

import { handlers } from './handlers';

/**
 * MSW server for Node / Vitest. `src/__tests__/setup.ts` starts it with
 * `onUnhandledRequest: 'error'`, resets its handlers after each test and
 * closes it after the file. Add a test's answers with `server.use(...)`.
 */
export const server = setupServer(...handlers);

// "METHOD url" of every request no handler matched since the last check.
// `onUnhandledRequest: 'error'` only makes the fetch fail: code that catches
// fetch errors (the refresh, a query's error state) swallows that, and the
// test would pass (spike F0.5). The setup fails the test from this list.
const unhandledRequests: string[] = [];

server.events.on('request:unhandled', ({ request }) => {
	unhandledRequests.push(`${request.method} ${request.url}`);
});

/**
 * Returns the requests no handler matched since the last call, and forgets
 * them.
 *
 * @returns `"METHOD url"` per request, oldest first; `[]` when none.
 */
export function takeUnhandledRequests(): string[] {
	return unhandledRequests.splice(0);
}

/**
 * Fails when a request reached no handler since the last check: the setup
 * runs it after every test, so such a test fails even when the code under
 * test caught the network error. Clears the list either way.
 *
 * @throws Error listing each unhandled `"METHOD url"`.
 */
export function assertNoUnhandledRequests(): void {
	const missed = takeUnhandledRequests();
	if (missed.length === 0) return;

	throw new Error(
		`MSW: ${missed.length} request(s) had no handler. Add one with server.use(...):\n` +
			missed.map((request) => `  ${request}`).join('\n'),
	);
}

const HOME_PATH = '/';

const RESOLVE_BASE = 'http://relay.invalid';

// Browsers drop tab and newline before parsing, so "/<tab>/evil.com" would become "//evil.com".
const CONTROL_CHARACTER = /[\u0000-\u001F\u007F]/;

// A route handler is no page to land on, and following next must never trigger one.
const ROUTE_HANDLER_PATH = /^\/api(?:[/?#]|$)/i;

function isReturnablePath(path: string): boolean {
	// Browsers read "//host" and "/\host" as another host.
	const second = path.charAt(1);
	return (
		path.startsWith('/') &&
		second !== '/' &&
		second !== '\\' &&
		!ROUTE_HANDLER_PATH.test(path)
	);
}

export function safeReturnPath(next: string | null | undefined): string {
	if (typeof next !== 'string' || CONTROL_CHARACTER.test(next)) {
		return HOME_PATH;
	}
	if (!isReturnablePath(next)) return HOME_PATH;

	// Check it again as the browser will resolve it: "/.//evil.com" lands on "//evil.com".
	const { pathname } = new URL(next, RESOLVE_BASE);
	return isReturnablePath(pathname) ? next : HOME_PATH;
}

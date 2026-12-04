const HOME_PATH = '/';

// Only the origin is taken from it (`next` is path-absolute); `.invalid` never
// resolves (RFC 2606).
const RESOLVE_BASE = 'http://relay.invalid';

// U+0000–U+001F and U+007F. Browsers drop tab and newline from a URL before
// parsing it, so `/<tab>/evil.com` would become the host-relative `//evil.com`.
const CONTROL_CHARACTER = /[\u0000-\u001F\u007F]/;

// This app's own route handlers (`/api/session/*`): a POST-only endpoint is no
// page to land on, and following `next` there must never trigger one.
const ROUTE_HANDLER_PATH = /^\/api(?:[/?#]|$)/i;

function isReturnablePath(path: string): boolean {
	const second = path.charAt(1);
	return (
		path.startsWith('/') &&
		second !== '/' &&
		second !== '\\' &&
		!ROUTE_HANDLER_PATH.test(path)
	);
}

/**
 * The page to go to after sign-in (and from `RedirectIfSignedIn`): `next`
 * when it is a path on this origin, else `/` (AUTH-02, the open-redirect
 * guard; `docs/specs/session.md` → Return paths).
 *
 * `next` is kept only when it starts with exactly one `/`, the next character
 * is neither `/` nor `\` (browsers read `//host` and `/\host` as another
 * host), it holds no control character, and it isn't one of this app's
 * `/api` route handlers. A scheme (`https://evil.com`) fails the first rule.
 * The path must still pass once its dot segments are resolved, as the browser
 * and Next's router resolve them before navigating: `/.//evil.com` lands on
 * `//evil.com`, `/./api/x` on `/api/x`.
 *
 * @param next - The `next` search param, decoded (`searchParams.get('next')`);
 *   `null` or `undefined` when absent.
 * @returns `next` unchanged, or `'/'`.
 */
export function safeReturnPath(next: string | null | undefined): string {
	if (typeof next !== 'string' || CONTROL_CHARACTER.test(next)) {
		return HOME_PATH;
	}
	if (!isReturnablePath(next)) return HOME_PATH;

	// The WHATWG parser also resolves `%2e` segments and `\` separators.
	const { pathname } = new URL(next, RESOLVE_BASE);
	return isReturnablePath(pathname) ? next : HOME_PATH;
}

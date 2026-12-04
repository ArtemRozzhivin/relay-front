// A path id that isn't a UUID is refused by the API anyway (`400
// VALIDATION_FAILED`); encoding keeps a stray `/`, `?` or `#` from turning it
// into another route or a query string before the API sees it.
const segment = (id: string) => encodeURIComponent(id);

/**
 * Every Relay API path the dashboard may call, grouped by resource, exactly as
 * `docs/relay/api.md` lists them and the API's controllers declare them.
 *
 * - **No `/api` prefix and no version**: the base URL comes from
 *   `NEXT_PUBLIC_API_URL` (`getPublicApiBaseUrl()`), never from the route.
 * - Ids are UUID strings and go through `encodeURIComponent`.
 * - Query strings are not built here: pass the defined values as `params`.
 * - The app's own same-origin handlers (`/api/session/*`) are not Relay
 *   routes: they live in `SESSION_ROUTES`.
 * - `GET /health` and `GET /ready` are left out on purpose: they serve the
 *   platform that runs the API, and the dashboard never calls them.
 */
export const API_ROUTES = {
	AUTH: {
		REGISTER: '/auth/register',
		LOGIN: '/auth/login',
		REFRESH: '/auth/refresh',
		LOGOUT: '/auth/logout',
	},
	JOBS: {
		LIST: '/jobs',
		CREATE: '/jobs',
		BY_ID: (id: string) => `/jobs/${segment(id)}`,
		CANCEL: (id: string) => `/jobs/${segment(id)}/cancel`,
		/** Re-drives one dead letter; `from: 'start'` goes in `params`. */
		RETRY: (id: string) => `/jobs/${segment(id)}/retry`,
		ERROR_REPORT: (id: string) => `/jobs/${segment(id)}/error-report`,
		DEAD_LETTERS: '/jobs/dead-letters',
		/** Re-drives dead letters in bulk: the filters go in the JSON body. */
		BULK_RETRY: '/jobs/retry',
	},
	PIPELINES: {
		CREATE: '/pipelines',
		BY_ID: (id: string) => `/pipelines/${segment(id)}`,
	},
	UPLOADS: {
		CREATE: '/uploads',
	},
	PRODUCTS: {
		LIST: '/products',
	},
	API_KEYS: {
		LIST: '/api-keys',
		CREATE: '/api-keys',
		REVOKE: (id: string) => `/api-keys/${segment(id)}/revoke`,
	},
	/** Role `ADMIN` only; not in the API's OpenAPI document. */
	ADMIN: {
		API_KEYS: {
			LIST: '/admin/api-keys',
			REVOKE: '/admin/api-keys/revoke',
		},
	},
	/**
	 * The Socket.IO namespace, on the API's own origin and default path:
	 * `io(getPublicApiBaseUrl() + API_ROUTES.SOCKET.NAMESPACE, …)`.
	 */
	SOCKET: {
		NAMESPACE: '/events',
	},
	/** The API's browsable reference, linked from the API keys screen. */
	DOCS: '/docs',
} as const;

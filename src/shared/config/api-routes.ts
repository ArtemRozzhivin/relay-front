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
		BY_ID: (id: string) => `/jobs/${encodeURIComponent(id)}`,
		CANCEL: (id: string) => `/jobs/${encodeURIComponent(id)}/cancel`,
		RETRY: (id: string) => `/jobs/${encodeURIComponent(id)}/retry`,
		ERROR_REPORT: (id: string) =>
			`/jobs/${encodeURIComponent(id)}/error-report`,
		DEAD_LETTERS: '/jobs/dead-letters',
		DEAD_LETTER_COUNTS: '/jobs/dead-letters/counts',
		BULK_RETRY: '/jobs/retry',
	},
	PIPELINES: {
		LIST: '/pipelines',
		CREATE: '/pipelines',
		BY_ID: (id: string) => `/pipelines/${encodeURIComponent(id)}`,
	},
	UPLOADS: {
		CREATE: '/uploads',
	},
	PRODUCTS: {
		LIST: '/products',
		EXPORT: '/products/export',
	},
	API_KEYS: {
		LIST: '/api-keys',
		CREATE: '/api-keys',
		REVOKE: (id: string) => `/api-keys/${encodeURIComponent(id)}/revoke`,
	},
	BILLING: {
		GET: '/billing',
		CHECKOUT: '/billing/checkout',
		PORTAL: '/billing/portal',
	},
	ADMIN: {
		API_KEYS: {
			LIST: '/admin/api-keys',
			REVOKE: '/admin/api-keys/revoke',
		},
	},
	SOCKET: {
		NAMESPACE: '/events',
	},
	DOCS: '/docs',
} as const;

// The largest `limit` a Relay list takes: it answers 400 to more.
export const API_MAX_PAGE_LIMIT = 100;

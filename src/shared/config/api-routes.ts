const segment = (id: string) => encodeURIComponent(id);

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
		RETRY: (id: string) => `/jobs/${segment(id)}/retry`,
		ERROR_REPORT: (id: string) => `/jobs/${segment(id)}/error-report`,
		DEAD_LETTERS: '/jobs/dead-letters',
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

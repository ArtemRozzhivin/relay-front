export const ROUTING_PATH = {
	HOME: '/',
	LOGIN: '/login',
	REGISTER: '/register',
	JOBS: '/jobs',
	JOB_DETAILS: (id: string) => `/jobs/${encodeURIComponent(id)}`,
	IMPORTS: {
		ROOT: '/imports',
		NEW: '/imports/new',
	},
	PIPELINES: '/pipelines',
	PIPELINE_DETAILS: (id: string) => `/pipelines/${encodeURIComponent(id)}`,
	FAILED_JOBS: '/failed',
	PRODUCTS: '/products',
	SETTINGS: {
		ROOT: '/settings',
		API_KEYS: '/settings/api-keys',
		BILLING: '/settings/billing',
	},
	PLAYGROUND: '/playground',
	ADMIN: {
		API_KEYS: '/admin/api-keys',
	},
} as const;

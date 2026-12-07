const segment = (id: string) => encodeURIComponent(id);

export const ROUTING_PATH = {
	HOME: '/',
	LOGIN: '/login',
	REGISTER: '/register',
	JOBS: '/jobs',
	JOB_DETAILS: (id: string) => `/jobs/${segment(id)}`,
	IMPORTS: {
		ROOT: '/imports',
		NEW: '/imports/new',
	},
	PIPELINE_DETAILS: (id: string) => `/pipelines/${segment(id)}`,
	FAILED_JOBS: '/failed',
	PRODUCTS: '/products',
	SETTINGS: {
		ROOT: '/settings',
		API_KEYS: '/settings/api-keys',
	},
	PLAYGROUND: '/playground',
	ADMIN: {
		API_KEYS: '/admin/api-keys',
	},
} as const;

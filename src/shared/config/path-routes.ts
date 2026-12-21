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

export const JOBS_FILTER_PARAMS = {
	status: 'status',
	type: 'type',
} as const;

export type JobsLinkFilters = Partial<
	Record<keyof typeof JOBS_FILTER_PARAMS, string>
>;

export function jobsHref(filters: JobsLinkFilters): string {
	const search = new URLSearchParams();
	for (const [key, param] of Object.entries(JOBS_FILTER_PARAMS)) {
		const value = filters[key as keyof JobsLinkFilters];
		if (value) search.set(param, value);
	}
	const query = search.toString();
	return query ? `${ROUTING_PATH.JOBS}?${query}` : ROUTING_PATH.JOBS;
}

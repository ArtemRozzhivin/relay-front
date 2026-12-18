import type { ROUTING_PATH } from './path-routes';

type TitlesOf<Paths> = {
	[Key in keyof Paths]: Paths[Key] extends string | ((id: string) => string)
		? string
		: TitlesOf<Paths[Key]>;
};

export const PAGE_TITLES = {
	HOME: 'Overview',
	LOGIN: 'Sign in',
	REGISTER: 'Create an account',
	JOBS: 'Jobs',
	JOB_DETAILS: 'Job details',
	IMPORTS: {
		ROOT: 'Imports',
		NEW: 'New import',
	},
	PIPELINES: 'Pipelines',
	PIPELINE_DETAILS: 'Pipeline',
	FAILED_JOBS: 'Failed jobs',
	PRODUCTS: 'Products',
	SETTINGS: {
		ROOT: 'Account',
		API_KEYS: 'API keys',
		BILLING: 'Billing',
	},
	PLAYGROUND: 'Playground',
	ADMIN: {
		API_KEYS: 'Admin · API keys',
	},
	NOT_FOUND: 'Page not found',
} as const satisfies TitlesOf<typeof ROUTING_PATH> & { NOT_FOUND: string };

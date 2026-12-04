// Ids come from the API (UUIDs) or the URL; encoding keeps a stray `/`, `?` or
// `#` from turning into another route or a query string.
const segment = (id: string) => encodeURIComponent(id);

/**
 * The dashboard's own screens, one entry per screen in `docs/relay/screens.md`,
 * the optional ones (playground, import history, admin keys) included. Link
 * and redirect through these; never hard-code a path.
 */
export const ROUTING_PATH = {
	/** The overview. */
	HOME: '/',
	LOGIN: '/login',
	REGISTER: '/register',
	JOBS: '/jobs',
	JOB_DETAILS: (id: string) => `/jobs/${segment(id)}`,
	IMPORTS: {
		/** Import history (optional screen). */
		ROOT: '/imports',
		NEW: '/imports/new',
	},
	PIPELINE_DETAILS: (id: string) => `/pipelines/${segment(id)}`,
	FAILED_JOBS: '/failed',
	PRODUCTS: '/products',
	SETTINGS: {
		/** The account page. */
		ROOT: '/settings',
		API_KEYS: '/settings/api-keys',
	},
	/** Optional screen. */
	PLAYGROUND: '/playground',
	/** Optional screen, role `ADMIN` only. */
	ADMIN: {
		API_KEYS: '/admin/api-keys',
	},
} as const;

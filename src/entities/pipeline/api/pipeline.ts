import { api } from '@/shared/api';

export const pipelineApi = api.injectEndpoints({
	endpoints: () => ({
		// plop:endpoint
	}),
});

// RTK Query hooks are re-exported here as you add endpoints
// (via `npm run g` → endpoint):
// plop:hook

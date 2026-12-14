import { api } from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';

import type { CreateUploadSlipResponse } from '../model/create-upload-slip';
import type { UploadSlip } from '../model/upload';

export const uploadApi = api.injectEndpoints({
	endpoints: (build) => ({
		createUploadSlip: build.mutation<UploadSlip, void>({
			query: () => ({
				url: API_ROUTES.UPLOADS.CREATE,
				method: HTTP_METHODS.POST,
			}),
			transformResponse: (response: CreateUploadSlipResponse) => response.data,
		}),
		// plop:endpoint
	}),
});

// No hook export: a tracked mutation would keep the slip's signed policy in the store.
// plop:hook

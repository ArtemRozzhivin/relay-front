import { api } from '@/shared/api';
import {
	API_ROUTES,
	HTTP_METHODS,
	REFRESH_CLIENT_TIMEOUT_MS,
} from '@/shared/config';

import type {
	RegisteredUser,
	RegisterRequest,
	RegisterResponse,
} from '../model/register';

export const sessionApi = api.injectEndpoints({
	endpoints: (build) => ({
		register: build.mutation<RegisteredUser, RegisterRequest>({
			// The API refuses unknown keys.
			query: ({ email, password }) => ({
				url: API_ROUTES.AUTH.REGISTER,
				method: HTTP_METHODS.POST,
				body: { email, password },
				// fetchBaseQuery has no deadline: a hung API would keep the form disabled for good.
				timeout: REFRESH_CLIENT_TIMEOUT_MS,
			}),
			transformResponse: (response: RegisterResponse) => response.data,
		}),
		// plop:endpoint
	}),
});

export const { useRegisterMutation } = sessionApi;
// plop:hook

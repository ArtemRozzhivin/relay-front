import { api } from '@/shared/api';
import { API_ROUTES, HTTP_METHODS } from '@/shared/config';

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
			}),
			transformResponse: (response: RegisterResponse) => response.data,
		}),
		// plop:endpoint
	}),
});

export const { useRegisterMutation } = sessionApi;
// plop:hook

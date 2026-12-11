import type {
	ApiErrorResponse,
	ApiSuccessResponse,
	AuthUser,
} from '@/shared/types';

import type { Credentials } from './credentials';

export type RegisterRequest = Credentials;

export type RegisteredUser = AuthUser & {
	createdAt: string;
	updatedAt: string;
};

export type RegisterResponse = ApiSuccessResponse<RegisteredUser>;
export type RegisterErrorResponse = ApiErrorResponse;

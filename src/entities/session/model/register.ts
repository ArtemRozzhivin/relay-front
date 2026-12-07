import type {
	ApiErrorResponse,
	ApiSuccessResponse,
	AuthUser,
} from '@/shared/types';

export type RegisterRequest = {
	email: string;
	password: string;
};

export type RegisteredUser = AuthUser & {
	createdAt: string;
	updatedAt: string;
};

export type RegisterResponse = ApiSuccessResponse<RegisteredUser>;
export type RegisterErrorResponse = ApiErrorResponse;

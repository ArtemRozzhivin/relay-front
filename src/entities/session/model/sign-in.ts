import type { ApiErrorResponse, SignedIn } from '@/shared/types';

export type SignInRequest = {
	email: string;
	password: string;
};

// The session handlers answer bare, without the envelope.
export type SignInResponse = SignedIn;
export type SignInErrorResponse = ApiErrorResponse;

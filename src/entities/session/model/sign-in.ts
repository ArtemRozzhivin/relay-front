import type { ApiErrorResponse, SignedIn } from '@/shared/types';

import type { Credentials } from './credentials';

export type SignInRequest = Credentials;

// The session handlers answer bare, without the envelope.
export type SignInResponse = SignedIn;
export type SignInErrorResponse = ApiErrorResponse;

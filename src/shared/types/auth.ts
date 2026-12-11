export const AUTH_ROLES = ['USER', 'ADMIN'] as const;

export type AuthRole = (typeof AUTH_ROLES)[number];

export type AuthUser = {
	id: string;
	email: string;
	role: AuthRole;
};

export type SignedIn = {
	accessToken: string;
	user: AuthUser & { createdAt?: string };
};

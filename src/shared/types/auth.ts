export type AuthRole = 'USER' | 'ADMIN';

export type AuthUser = {
	id: string;
	email: string;
	role: AuthRole;
};

export type SignedIn = {
	accessToken: string;
	user: AuthUser & { createdAt?: string };
};

import { env } from './env';

export function getPublicApiBaseUrl(): string {
	// env.ts makes the URL required and absolute, so there is no empty case to handle.
	return env.NEXT_PUBLIC_API_URL.trim().replace(/\/+$/, '');
}

import { env } from './env';

export function getPublicApiBaseUrl(): string {
	return env.NEXT_PUBLIC_API_URL.trim().replace(/\/+$/, '');
}

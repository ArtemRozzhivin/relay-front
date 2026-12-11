import { createEnv } from '@t3-oss/env-nextjs';
import * as z from 'zod';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isLoopbackHost(hostname: string): boolean {
	return LOOPBACK_HOSTS.has(hostname);
}

// Not URL.canParse: Next's default browser targets (Chrome 111, Safari 16.4) lack it.
function isOrigin(value: string): boolean {
	try {
		const { pathname, search, hash } = new URL(value);
		return pathname === '/' && search === '' && hash === '';
	} catch {
		return false;
	}
}

function isPlainHttpOffLoopback(value: string): boolean {
	try {
		const { protocol, hostname } = new URL(value);
		return protocol === 'http:' && !isLoopbackHost(hostname);
	} catch {
		return false;
	}
}

export const env = createEnv({
	server: {
		NODE_ENV: z
			.enum(['development', 'test', 'production'])
			.default('development'),
	},
	client: {
		// The protocol check refuses `localhost:3000`, which `new URL()` reads as the scheme `localhost:`.
		// The session handlers send passwords here from the server, where no mixed-content block applies.
		NEXT_PUBLIC_API_URL: z
			.url({ protocol: /^https?$/ })
			.refine(
				isOrigin,
				'The API URL must be an origin, like https://api.example.com, with no path, query or fragment: socket.io reads a path as its namespace, so the socket would never connect.',
			)
			.refine(
				(value) =>
					process.env.NODE_ENV !== 'production' ||
					!isPlainHttpOffLoopback(value),
				'A production build needs an https:// API URL, unless its host is localhost.',
			),
		NEXT_PUBLIC_TEST_JOB_TYPES: z
			.stringbool({ truthy: ['true'], falsy: ['false'] })
			.default(false),
	},
	experimental__runtimeEnv: {
		NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
		NEXT_PUBLIC_TEST_JOB_TYPES: process.env.NEXT_PUBLIC_TEST_JOB_TYPES,
	},
	emptyStringAsUndefined: true,
});

export const TEST_JOB_TYPES_ENABLED: boolean = env.NEXT_PUBLIC_TEST_JOB_TYPES;

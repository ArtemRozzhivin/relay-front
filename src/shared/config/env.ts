import { createEnv } from '@t3-oss/env-nextjs';
import * as z from 'zod';

export const env = createEnv({
	server: {
		NODE_ENV: z
			.enum(['development', 'test', 'production'])
			.default('development'),
	},
	client: {
		// The protocol check refuses `localhost:3000`, which `new URL()` reads as the scheme `localhost:`.
		NEXT_PUBLIC_API_URL: z.url({ protocol: /^https?$/ }),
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

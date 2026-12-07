import { createEnv } from '@t3-oss/env-nextjs';
import { z } from 'zod';

export const env = createEnv({
	server: {
		NODE_ENV: z
			.enum(['development', 'test', 'production'])
			.default('development'),
	},
	client: {
		// The protocol check refuses `localhost:3000`, which `new URL()` reads as the scheme `localhost:`.
		NEXT_PUBLIC_API_URL: z.url({ protocol: /^https?$/ }),
	},
	experimental__runtimeEnv: {
		NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
	},
	emptyStringAsUndefined: true,
});

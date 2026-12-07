import { describe, expect, it } from 'vitest';

import nextConfig from '../../../next.config';

describe('next.config headers', () => {
	it('WHEN any path is served THEN it refuses to be framed, by CSP and by X-Frame-Options', async () => {
		const rules = await nextConfig.headers?.();

		expect(rules).toStrictEqual([
			{
				source: '/:path*',
				headers: [
					{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
					{ key: 'X-Frame-Options', value: 'DENY' },
				],
			},
		]);
	});
});

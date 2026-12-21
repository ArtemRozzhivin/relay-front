// @vitest-environment node
import { http, passthrough } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '@/shared/api/msw';
import { SITE_NAME, SITE_STATEMENT } from '@/shared/config';

import Image, { alt, contentType, size } from './opengraph-image';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('the shared link image', () => {
	it('WHEN it is declared THEN it is a 1200×630 PNG whose alt text names Relay and its statement', () => {
		expect(size).toStrictEqual({ width: 1200, height: 630 });
		expect(contentType).toBe('image/png');
		expect(alt).toContain(SITE_NAME);
		expect(alt).toContain(SITE_STATEMENT);
	});

	it('WHEN it is drawn, with no network THEN the answer is a PNG of the declared size', async () => {
		// The renderer loads its WebAssembly from a data: URL, a local read that MSW would call unhandled.
		server.use(
			http.get('*', ({ request }) =>
				request.url.startsWith('data:') ? passthrough() : undefined,
			),
		);

		const response = await Image();
		const png = Buffer.from(await response.arrayBuffer());

		expect(response.headers.get('content-type')).toBe('image/png');
		expect([...png.subarray(0, 8)]).toStrictEqual(PNG_SIGNATURE);
		// IHDR, the first chunk, holds the width and height at bytes 16 and 20.
		expect(png.readUInt32BE(16)).toBe(size.width);
		expect(png.readUInt32BE(20)).toBe(size.height);
	});
});

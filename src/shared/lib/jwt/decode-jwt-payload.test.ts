import { describe, expect, it } from 'vitest';

import { decodeJwtPayload } from './decode-jwt-payload';

const base64Url = (text: string): string =>
	btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const utf8Base64Url = (text: string): string =>
	base64Url(String.fromCharCode(...new TextEncoder().encode(text)));

const HEADER = base64Url('{"alg":"HS256","typ":"JWT"}');

describe('decodeJwtPayload', () => {
	it("WHEN given the API's access token THEN its claims come back, unverified", () => {
		const claims = {
			sub: '0f6b9a2e-6c1d-4e8f-9a0b-1c2d3e4f5a6b',
			email: 'seller@example.com',
			role: 'ADMIN',
			iat: 1_796_000_000,
			exp: 1_796_000_900,
		};
		const token = `${HEADER}.${base64Url(JSON.stringify(claims))}.not-checked`;

		expect(decodeJwtPayload(token)).toStrictEqual(claims);
	});

	it('WHEN the payload holds non-ASCII text and base64url characters THEN it decodes as UTF-8', () => {
		const claims = { email: 'zoë@exämple.com', note: '>>>???' };
		const token = `${HEADER}.${utf8Base64Url(JSON.stringify(claims))}.sig`;

		expect(decodeJwtPayload(token)).toStrictEqual(claims);
	});

	it.each([
		['two parts', `${HEADER}.${base64Url('{}')}`],
		['an empty payload', `${HEADER}..sig`],
		['a payload that is not base64url', `${HEADER}.%%%.sig`],
		['a payload that is not JSON', `${HEADER}.${base64Url('not json')}.sig`],
		['a JSON array', `${HEADER}.${base64Url('[1,2]')}.sig`],
		['a JSON string', `${HEADER}.${base64Url('"text"')}.sig`],
		['an empty string', ''],
	])('WHEN the token has %s THEN null, without throwing', (_label, token) => {
		expect(decodeJwtPayload(token)).toBeNull();
	});
});

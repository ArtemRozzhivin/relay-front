import { describe, expect, it } from 'vitest';

import { safeReturnPath } from './safe-return-path';

describe('safeReturnPath', () => {
	it.each([
		['/'],
		['/jobs'],
		['/jobs?status=QUEUED&type=MOCK'],
		['/jobs/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'],
		['/pipelines/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b#failed'],
		['/settings/api-keys'],
		['/apiary'],
		['/jobs/../settings'],
		['/jobs?next=//evil.com'],
		['/jobs?q=a/../b#/..//x'],
	])('WHEN next is the same-origin path %s THEN it is kept', (next) => {
		expect(safeReturnPath(next)).toBe(next);
	});

	it.each([
		['a protocol-relative URL', '//evil.com'],
		['a backslash host', '/\\evil.com'],
		['a tab before the host', '/\t/evil.com'],
		['a newline before the host', '/\n/evil.com'],
		['a control character later on', '/jobs\u0000'],
		['DEL', '/jobs\u007F'],
		['an absolute URL', 'https://evil.com'],
		['a javascript: URL', 'javascript:alert(1)'],
		['a relative path without a leading slash', 'jobs'],
		['a leading space', ' /jobs'],
		['a session route handler', '/api/session/logout'],
		['the /api root', '/api'],
		['/api with a query', '/api?x=1'],
		['/API in capitals', '/API/session/logout'],
		['a dot segment before the host', '/.//evil.com'],
		['a double-dot segment before the host', '/..//evil.com'],
		['a segment walked back to the host', '/x/..//evil.com'],
		['an encoded dot segment', '/%2e//evil.com'],
		['backslash-separated dot segments', '/x\\..\\/evil.com'],
		['a dot segment before /api', '/./api/session/logout'],
		['an encoded walk back to /api', '/jobs/%2E%2E/api/session/logout'],
		['an empty string', ''],
		['null', null],
		['undefined', undefined],
	])('WHEN next is %s THEN /', (_label, next) => {
		expect(safeReturnPath(next)).toBe('/');
	});
});

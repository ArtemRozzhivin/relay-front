import { describe, expect, it } from 'vitest';

import { isAllowedReportUrl } from './is-allowed-report-url';

const S3_LINK =
	'https://relay-dev.s3.eu-central-1.amazonaws.com/error-reports/job.csv?X-Amz-Signature=abc';
const EMULATOR_LINK =
	'http://localhost:9000/relay-e2e/error-reports/job.csv?X-Amz-Signature=abc';

describe('isAllowedReportUrl', () => {
	it.each(['https://relay-jobs.duckdns.org', 'http://localhost:3000'])(
		'WHEN the link is https THEN it is allowed, whatever the API (%s)',
		(api) => {
			expect(isAllowedReportUrl(S3_LINK, api)).toBe(true);
		},
	);

	it.each([
		'http://localhost:3000',
		'http://127.0.0.1:3000',
		'http://[::1]:3000',
	])(
		'WHEN the API is plain http on this machine (%s) THEN a plain http link, as the local S3 emulator signs, is allowed',
		(api) => {
			expect(isAllowedReportUrl(EMULATOR_LINK, api)).toBe(true);
		},
	);

	it.each(['https://relay-jobs.duckdns.org', 'http://192.168.1.20:3000'])(
		'WHEN the API is %s THEN a plain http link is refused',
		(api) => {
			expect(isAllowedReportUrl(EMULATOR_LINK, api)).toBe(false);
		},
	);

	it.each([
		'javascript:alert(document.cookie)',
		'data:text/html,<script>alert(1)</script>',
		'file:///etc/passwd',
		'/error-reports/job.csv',
		'not a url',
	])('WHEN the link is %s THEN it is refused', (url) => {
		expect(isAllowedReportUrl(url, 'http://localhost:3000')).toBe(false);
	});
});

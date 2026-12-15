import { describe, expect, it } from 'vitest';

import { isHttpsUrl } from './is-https-url';

describe('isHttpsUrl', () => {
	it.each([
		['a Checkout link', 'https://checkout.stripe.com/c/pay/cs_test_a1b2c3'],
		['a Portal link', 'https://billing.stripe.com/p/session/test_a1b2c3'],
		[
			'a scheme in capitals',
			'HTTPS://checkout.stripe.com/c/pay/cs_test_a1b2c3',
		],
	])('WHEN the url is %s THEN it is followed', (_label, url) => {
		expect(isHttpsUrl(url)).toBe(true);
	});

	it.each([
		['plain http', 'http://checkout.stripe.com/c/pay/cs_test_a1b2c3'],
		['a javascript: URL', 'javascript:alert(document.cookie)'],
		['a javascript: URL in mixed case', 'JavaScript:alert(1)'],
		['a javascript: URL split by a tab', 'java\tscript:alert(1)'],
		['a data: URL', 'data:text/html,<script>alert(1)</script>'],
		['a protocol-relative URL', '//checkout.stripe.com/c/pay/cs_test_a1b2c3'],
		['a path', '/settings/billing'],
		['an empty string', ''],
		['text that is no URL', 'not a url'],
	])('WHEN the url is %s THEN it is refused', (_label, url) => {
		expect(isHttpsUrl(url)).toBe(false);
	});
});

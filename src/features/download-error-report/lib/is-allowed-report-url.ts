import { isLoopbackHost } from '@/shared/config';

// Not URL.canParse: Next's default browser targets (Chrome 111, Safari 16.4) lack it.
function parseUrl(value: string): URL | null {
	try {
		return new URL(value);
	} catch {
		return null;
	}
}

export function isAllowedReportUrl(url: string, apiBaseUrl: string): boolean {
	const report = parseUrl(url);
	if (report === null) return false;
	if (report.protocol === 'https:') return true;
	const api = parseUrl(apiBaseUrl);
	// A local stack's S3 emulator serves plain http, as the local API itself does.
	return (
		report.protocol === 'http:' &&
		api?.protocol === 'http:' &&
		isLoopbackHost(api.hostname)
	);
}

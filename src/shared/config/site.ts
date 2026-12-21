export const SITE_NAME = 'Relay';

export const SITE_STATEMENT =
	'Relay imports and enriches your store’s catalogue in the background.';

// Vercel sets it on its builds: the production domain, with no scheme. Without it, links stay relative.
export function siteOrigin(
	host: string | undefined = process.env.VERCEL_PROJECT_PRODUCTION_URL,
): URL | undefined {
	return host ? new URL(`https://${host}`) : undefined;
}

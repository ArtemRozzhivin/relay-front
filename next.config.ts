import './src/shared/config/env';

import type { NextConfig } from 'next';

import { securityHeaderRules } from './src/shared/config/security-headers';

const nextConfig: NextConfig = {
	async headers() {
		return securityHeaderRules({
			production: process.env.NODE_ENV === 'production',
		});
	},
	// Nothing renders next/image, so its optimizer endpoint, /_next/image, stays off.
	images: { unoptimized: true },
	turbopack: {
		rules: {
			'*.svg': {
				loaders: ['@svgr/webpack'],
				as: '*.js',
			},
		},
	},
};

export default nextConfig;

import './src/shared/config/env';

import type { NextConfig } from 'next';

import { SECURITY_HEADERS } from './src/shared/config/security-headers';

const nextConfig: NextConfig = {
	async headers() {
		return [{ source: '/:path*', headers: [...SECURITY_HEADERS] }];
	},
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

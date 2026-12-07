import './src/shared/config/env';

import type { NextConfig } from 'next';
import bundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = bundleAnalyzer({
	enabled: process.env.ANALYZE === 'true',
});

const nextConfig: NextConfig = {
	turbopack: {
		rules: {
			'*.svg': {
				loaders: ['@svgr/webpack'],
				as: '*.js',
			},
		},
	},
	webpack(config) {
		const fileLoaderRule = config.module.rules.find(
			(rule: { test?: RegExp }) =>
				rule.test instanceof RegExp && rule.test.test('.svg'),
		);
		const fileLoaderRuleAsObject = fileLoaderRule as {
			issuer?: { and?: RegExp[] };
			resourceQuery?: { not?: RegExp[] };
			exclude?: RegExp;
		};
		const resourceQueryNot = fileLoaderRuleAsObject.resourceQuery?.not ?? [];

		config.module.rules.push(
			{
				...fileLoaderRuleAsObject,
				test: /\.svg$/i,
				resourceQuery: /url/,
			},
			{
				test: /\.svg$/i,
				issuer: fileLoaderRuleAsObject.issuer,
				resourceQuery: { not: [...resourceQueryNot, /url/] },
				use: ['@svgr/webpack'],
			},
		);

		fileLoaderRuleAsObject.exclude = /\.svg$/i;

		return config;
	},
};

export default withBundleAnalyzer(nextConfig);

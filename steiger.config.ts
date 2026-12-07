import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
	...fsd.configs.recommended,
	{
		rules: {
			// The template ships empty layers.
			'fsd/insignificant-slice': 'off',
			'fsd/excessive-slicing': 'warn',
			// Flags infrastructure segment names FSD's own docs use (shared/assets, app/store).
			'fsd/segments-by-purpose': 'off',
			// Next.js reserves src/pages, so the layer is _pages; ESLint boundaries covers it instead.
			'fsd/typo-in-layer-name': 'off',
		},
	},
	{
		ignores: ['**/*.test.*', '**/*.stories.*'],
	},
]);

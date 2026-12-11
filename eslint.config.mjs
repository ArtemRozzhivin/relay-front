import jsonPlugin from '@eslint/json';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import eslintConfigPrettier from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import unusedImports from 'eslint-plugin-unused-imports';
import tseslint from 'typescript-eslint';

const eslintConfig = [
	{
		ignores: [
			'node_modules/',
			'.next/**',
			'build/',
			'dist/',
			'out/',
			'public/',
			'coverage/',
			'.claude/**',
			'playwright-report/',
			'test-results/',
			'blob-report/',
		],
	},
	...nextCoreWebVitals,
	eslintConfigPrettier,
	{
		files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx', '**/*.mjs'],
		plugins: {
			'@typescript-eslint': tseslint.plugin,
			'unused-imports': unusedImports,
			'simple-import-sort': simpleImportSort,
			json: jsonPlugin,
			prettier: eslintPluginPrettierRecommended,
		},
		rules: {
			semi: ['error', 'always'],
			'@typescript-eslint/explicit-function-return-type': 'off',
			'@typescript-eslint/explicit-module-boundary-types': 'off',
			'no-console':
				process.env.NODE_ENV === 'production'
					? ['warn', { allow: ['warn', 'error'] }]
					: 'off',
			'react/jsx-uses-react': 'off',
			'react/react-in-jsx-scope': 'off',
			'simple-import-sort/imports': [
				'error',
				{
					groups: [
						['^\\u0000'],
						['^react', '^next', '^@?\\w'],
						['^@/app(/.*)?$'],
						['^@/_pages(/.*)?$'],
						['^@/widgets(/.*)?$'],
						['^@/features(/.*)?$'],
						['^@/entities(/.*)?$'],
						['^@/shared(/.*)?$'],
						['^@/'],
						['^\\.'],
						['^.+\\.(module.css|module.scss)$'],
						['^.+\\.(gif|png|svg|jpg)$'],
					],
				},
			],
			'@typescript-eslint/no-unused-vars': 'off',
			'unused-imports/no-unused-imports': ['warn'],
			'unused-imports/no-unused-vars': [
				'warn',
				{
					vars: 'all',
					varsIgnorePattern: '^_',
					args: 'after-used',
					argsIgnorePattern: '^_',
				},
			],
			'@typescript-eslint/no-explicit-any': 'warn',
			'import/no-cycle': ['error', { ignoreExternal: true }],
			'no-restricted-syntax': [
				'error',
				{
					selector:
						"ImportDeclaration[source.value='zod'] > :matches(ImportSpecifier[imported.name='z'], ImportDefaultSpecifier)",
					message:
						"Use `import * as z from 'zod'`: the `z` object holds all of zod, locales included, so it can't be tree-shaken.",
				},
			],
		},
	},
	{
		files: ['src/**/*.{ts,tsx}'],
		ignores: ['**/*.test.*', '**/*.spec.*', 'src/__tests__/**'],
		plugins: { boundaries },
		settings: {
			'import/resolver': {
				typescript: { project: './tsconfig.json' },
			},
			'boundaries/include': [
				'src/app/**',
				'src/_pages/**',
				'src/widgets/**',
				'src/features/**',
				'src/entities/**',
				'src/shared/**',
			],
			'boundaries/elements': [
				{ type: 'app', pattern: 'src/app', mode: 'folder' },
				{ type: 'pages', pattern: 'src/_pages/*', mode: 'folder' },
				{ type: 'widgets', pattern: 'src/widgets/*', mode: 'folder' },
				{ type: 'features', pattern: 'src/features/*', mode: 'folder' },
				{ type: 'entities', pattern: 'src/entities/*', mode: 'folder' },
				{ type: 'shared', pattern: 'src/shared', mode: 'folder' },
			],
		},
		rules: {
			'boundaries/element-types': [
				'error',
				{
					default: 'disallow',
					rules: [
						{
							from: 'app',
							allow: ['pages', 'widgets', 'features', 'entities', 'shared'],
						},
						{
							from: 'pages',
							allow: ['widgets', 'features', 'entities', 'shared'],
						},
						{ from: 'widgets', allow: ['features', 'entities', 'shared'] },
						{ from: 'features', allow: ['entities', 'shared'] },
						// entities → entities for @x only: Steiger refuses cross-entity imports that skip it.
						{ from: 'entities', allow: ['entities', 'shared'] },
						{ from: 'shared', allow: ['shared'] },
					],
				},
			],
			'boundaries/entry-point': [
				'error',
				{
					default: 'disallow',
					rules: [
						{ target: ['pages', 'widgets', 'features'], allow: 'index.ts' },
						{ target: ['entities'], allow: ['index.ts', '@x/*.ts'] },
						{ target: ['app', 'shared'], allow: '**' },
					],
				},
			],
		},
	},
	{
		files: ['src/features/session-server/**/*.{ts,tsx}'],
		ignores: ['**/*.test.*', '**/*.spec.*'],
		rules: {
			'@typescript-eslint/no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: [
								'@/shared/api',
								'@/shared/api/**',
								'@/shared/ui',
								'@/shared/ui/**',
								'@/shared/lib/hooks',
								'@/shared/lib/hooks/**',
							],
							message:
								'features/session-server is server code: no @/shared/api, @/shared/ui or @/shared/lib/hooks (docs/STRUCTURE.md → Server code).',
						},
						{
							group: ['@/entities/*', '@/entities/*/**'],
							allowTypeImports: true,
							message:
								'features/session-server may import only types from entities: use `import type` (docs/STRUCTURE.md → Server code).',
						},
					],
				},
			],
		},
	},
	{
		files: [
			'*.config.{js,mjs,ts}',
			'plopfile.mjs',
			'commitlint.config.mjs',
			'steiger.config.ts',
		],
		rules: {
			'import/no-anonymous-default-export': 'off',
		},
	},
];

export default eslintConfig;

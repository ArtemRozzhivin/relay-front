import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import eslintConfigPrettier from 'eslint-config-prettier';
import boundaries from 'eslint-plugin-boundaries';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import unusedImports from 'eslint-plugin-unused-imports';
import tseslint from 'typescript-eslint';

const PUBLIC_API = {
	pages: { to: { element: { type: 'pages', fileInternalPath: 'index.ts' } } },
	widgets: {
		to: { element: { type: 'widgets', fileInternalPath: 'index.ts' } },
	},
	features: {
		to: { element: { type: 'features', fileInternalPath: 'index.ts' } },
	},
	entities: {
		to: {
			element: { type: 'entities', fileInternalPath: ['index.ts', '@x/*.ts'] },
		},
	},
	shared: { to: { element: { type: 'shared' } } },
};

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
		files: ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts}'],
		plugins: {
			'@typescript-eslint': tseslint.plugin,
			'unused-imports': unusedImports,
			'simple-import-sort': simpleImportSort,
		},
		rules: {
			'no-console': ['error', { allow: ['warn', 'error'] }],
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
				{ type: 'app', pattern: 'src/app' },
				{ type: 'pages', pattern: 'src/_pages/*' },
				{ type: 'widgets', pattern: 'src/widgets/*' },
				{ type: 'features', pattern: 'src/features/*' },
				{ type: 'entities', pattern: 'src/entities/*' },
				{ type: 'shared', pattern: 'src/shared' },
			],
		},
		rules: {
			'boundaries/dependencies': [
				'error',
				{
					default: 'disallow',
					message:
						"{{from.type}} may not import {{to.type}} file {{to.internalPath}}: import only from a lower layer, through its public API (index.ts, or an entity's @x/*.ts).",
					policies: [
						{
							from: { element: { type: 'app' } },
							allow: [
								PUBLIC_API.pages,
								PUBLIC_API.widgets,
								PUBLIC_API.features,
								PUBLIC_API.entities,
								PUBLIC_API.shared,
							],
						},
						{
							from: { element: { type: 'pages' } },
							allow: [
								PUBLIC_API.widgets,
								PUBLIC_API.features,
								PUBLIC_API.entities,
								PUBLIC_API.shared,
							],
						},
						{
							from: { element: { type: 'widgets' } },
							allow: [
								PUBLIC_API.features,
								PUBLIC_API.entities,
								PUBLIC_API.shared,
							],
						},
						{
							from: { element: { type: 'features' } },
							allow: [PUBLIC_API.entities, PUBLIC_API.shared],
						},
						// entities → entities for @x only: Steiger refuses cross-entity imports that skip it.
						{
							from: { element: { type: 'entities' } },
							allow: [PUBLIC_API.entities, PUBLIC_API.shared],
						},
						{
							from: { element: { type: 'shared' } },
							allow: [PUBLIC_API.shared],
						},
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
		files: ['*.config.{js,mjs,ts,mts}', 'plopfile.mjs'],
		rules: {
			'import/no-anonymous-default-export': 'off',
		},
	},
	{
		// Command-line scripts: the console is their output.
		files: ['scripts/**', 'e2e/stack/**'],
		rules: {
			'no-console': 'off',
		},
	},
];

export default eslintConfig;

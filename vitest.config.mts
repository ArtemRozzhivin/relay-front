import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

// Not jsdom's default 3000, the API's origin: a relative /api/session/* call must reach the app.
const TEST_APP_URL = 'http://localhost:3001';

export default defineConfig({
	plugins: [tsconfigPaths(), react()],
	test: {
		globals: true,
		environment: 'jsdom',
		env: {
			NEXT_PUBLIC_API_URL: 'http://localhost:3000',
			NEXT_PUBLIC_TEST_JOB_TYPES: 'true',
			TEST_APP_URL,
		},
		environmentOptions: { jsdom: { url: TEST_APP_URL } },
		setupFiles: './src/__tests__/setup.ts',
		exclude: [...configDefaults.exclude, '.claude/worktrees/**', 'e2e/**'],
		coverage: {
			provider: 'v8',
			reporter: ['text', 'html'],
			include: ['src/**/*.{ts,tsx}'],
			exclude: [
				'src/**/*.{test,spec}.*',
				'src/**/index.ts',
				'src/**/*.d.ts',
				'src/__tests__/**',
				'src/shared/ui/**',
			],
			thresholds: { statements: 0, branches: 0, functions: 0, lines: 0 },
		},
	},
});

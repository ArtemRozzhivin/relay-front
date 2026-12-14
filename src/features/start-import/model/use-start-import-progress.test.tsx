import { act, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';

import { uploadSlip } from '@/__tests__/fixtures';
import {
	installNodeFormData,
	renderHookWithProviders,
	signedInState,
} from '@/__tests__/test-utils';

import { type UploadResult, uploadToPresignedPost } from '../api';
import { useStartImport } from './use-start-import';

vi.mock('next/navigation', () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('../api', async (importOriginal) => ({
	...(await importOriginal<typeof import('../api')>()),
	uploadToPresignedPost: vi.fn(),
}));

const csvFile = () =>
	new File(['sku,name,price,currency\nA-1,Mug,9.50,EUR\n'], 'products.csv', {
		type: 'text/csv',
	});

beforeEach(async () => {
	// The check reads the file with arrayBuffer(), which jsdom's Blob lacks.
	await installNodeFormData();
});

describe('useStartImport upload progress', () => {
	it('WHEN the upload reports a percent it already shows THEN the flow doesn’t render again, and a new percent does', async () => {
		let report!: (percent: number) => void;
		let finish!: (result: UploadResult) => void;
		vi.mocked(uploadToPresignedPost).mockImplementation(
			(_slip, _file, options = {}) => {
				report = (percent) => options.onProgress?.(percent);
				return new Promise((resolve) => {
					finish = resolve;
				});
			},
		);
		server.use(
			http.post(`${apiUrl}${API_ROUTES.UPLOADS.CREATE}`, () =>
				ok(uploadSlip()),
			),
		);
		let renders = 0;
		const { result } = renderHookWithProviders(
			() => {
				renders += 1;
				return useStartImport();
			},
			{ preloadedState: signedInState() },
		);
		await act(() => result.current.chooseFiles([csvFile()]));
		let running!: Promise<void>;
		act(() => {
			running = result.current.start('import-only');
		});
		await waitFor(() => expect(result.current.state.status).toBe('uploading'));
		act(() => report(5));
		// React may render once more before it starts bailing out on an unchanged state.
		act(() => report(5));
		const settled = renders;

		act(() => {
			report(5);
			report(5);
			report(5);
		});
		expect(renders).toBe(settled);
		expect(result.current.state).toMatchObject({ percent: 5 });

		act(() => report(6));
		expect(renders).toBeGreaterThan(settled);
		expect(result.current.state).toMatchObject({ percent: 6 });
		finish({ ok: false, failure: { kind: 'network' } });
		await act(() => running);
	});
});

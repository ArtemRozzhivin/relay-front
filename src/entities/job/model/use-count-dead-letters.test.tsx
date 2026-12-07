import { StrictMode } from 'react';
import { screen, waitFor } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, fail, ok, server } from '@/shared/api/msw';
import { API_ROUTES } from '@/shared/config';
import { Text } from '@/shared/ui';

import {
	renderHookWithProviders,
	renderWithProviders,
} from '@/__tests__/test-utils';

import type { DeadLetterErrorCode } from './job-error-code';
import { useCountDeadLetters } from './use-count-dead-letters';

function answerCounts(remaining: Record<DeadLetterErrorCode, number>) {
	const bodies: unknown[] = [];
	server.use(
		http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, async ({ request }) => {
			const body = (await request.json()) as { errorCode: DeadLetterErrorCode };
			bodies.push(body);
			return ok(
				{ redriven: 0, remaining: remaining[body.errorCode] },
				{ status: 202 },
			);
		}),
	);
	return bodies;
}

function Count({ errorCode }: { errorCode: DeadLetterErrorCode }) {
	const { count, isLoading, error } = useCountDeadLetters({ errorCode });

	if (isLoading) return <Text>Counting {errorCode}</Text>;
	if (error) return <Text>{error.code}</Text>;
	return (
		<Text>
			{errorCode}: {count}
		</Text>
	);
}

const COUNTS = {
	TERMINAL_FAILURE: 3,
	ATTEMPTS_EXHAUSTED: 7,
	DELIVERY_ABANDONED: 0,
};

describe('useCountDeadLetters', () => {
	it('WHEN two components count one filter THEN one POST with dryRun: true answers both (FAIL-03)', async () => {
		const bodies = answerCounts(COUNTS);

		renderWithProviders(
			<>
				<Count errorCode="ATTEMPTS_EXHAUSTED" />
				<Count errorCode="ATTEMPTS_EXHAUSTED" />
			</>,
		);

		expect(await screen.findAllByText('ATTEMPTS_EXHAUSTED: 7')).toHaveLength(2);
		expect(bodies).toStrictEqual([
			{ errorCode: 'ATTEMPTS_EXHAUSTED', dryRun: true },
		]);
	});

	it('WHEN three reasons are counted in Strict Mode THEN exactly three dry runs are sent', async () => {
		const bodies = answerCounts(COUNTS);

		renderWithProviders(
			<StrictMode>
				<Count errorCode="TERMINAL_FAILURE" />
				<Count errorCode="ATTEMPTS_EXHAUSTED" />
				<Count errorCode="DELIVERY_ABANDONED" />
			</StrictMode>,
		);

		expect(await screen.findByText('TERMINAL_FAILURE: 3')).toBeInTheDocument();
		expect(
			await screen.findByText('ATTEMPTS_EXHAUSTED: 7'),
		).toBeInTheDocument();
		expect(
			await screen.findByText('DELIVERY_ABANDONED: 0'),
		).toBeInTheDocument();
		expect(bodies).toHaveLength(3);
	});

	it('WHEN the counts unmount and mount again THEN the cached count is reused', async () => {
		const bodies = answerCounts(COUNTS);
		const { store, unmount } = renderWithProviders(
			<Count errorCode="TERMINAL_FAILURE" />,
		);
		expect(await screen.findByText('TERMINAL_FAILURE: 3')).toBeInTheDocument();
		unmount();

		renderWithProviders(<Count errorCode="TERMINAL_FAILURE" />, { store });

		expect(screen.getByText('TERMINAL_FAILURE: 3')).toBeInTheDocument();
		expect(bodies).toHaveLength(1);
	});

	it('WHEN the count is rate limited THEN the error carries Retry-After and no count', async () => {
		server.use(
			http.post(`${apiUrl}${API_ROUTES.JOBS.BULK_RETRY}`, () =>
				fail(429, 'TOO_MANY_REQUESTS', 'Too many requests', {
					headers: { 'Retry-After': '40' },
				}),
			),
		);

		const { result } = renderHookWithProviders(() =>
			useCountDeadLetters({ errorCode: 'TERMINAL_FAILURE' }),
		);

		await waitFor(() =>
			expect(result.current.error).toMatchObject({
				code: 'TOO_MANY_REQUESTS',
				retryAfterSeconds: 40,
			}),
		);
		expect(result.current.count).toBeUndefined();
	});
});

import { screen } from '@testing-library/react';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { apiUrl, ok, server } from '@/shared/api/msw';
import { API_ROUTES, ROUTING_PATH } from '@/shared/config';

import { billing, PRO_LIMITS } from '@/__tests__/fixtures';
import { renderWithProviders, signedInState } from '@/__tests__/test-utils';

import { PlanMeter } from './plan-meter';

function answerBilling(answer: ReturnType<typeof billing>): void {
	server.use(http.get(`${apiUrl}${API_ROUTES.BILLING.GET}`, () => ok(answer)));
}

describe('PlanMeter', () => {
	it('WHEN billing loads THEN one link to Billing names the plan and the AI products used this month', async () => {
		answerBilling(billing());

		renderWithProviders(<PlanMeter />, { preloadedState: signedInState() });

		const link = await screen.findByRole('link', {
			name: /^Free plan\s?, 12 of 100\s?AI products this month$/,
		});
		expect(link).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
	});

	it('WHEN the account is on Pro THEN the meter names Pro and its allowance', async () => {
		answerBilling(
			billing({
				plan: 'PRO',
				limits: PRO_LIMITS,
				usage: { ...billing().usage, aiProducts: 1200 },
			}),
		);

		renderWithProviders(<PlanMeter />, { preloadedState: signedInState() });

		expect(await screen.findByText('Pro plan')).toBeVisible();
		expect(screen.getByText('1,200 of 5,000')).toBeVisible();
	});

	it('WHEN billing has not loaded THEN nothing shows', () => {
		const { container } = renderWithProviders(<PlanMeter />, {
			preloadedState: signedInState(),
		});

		expect(container).toBeEmptyDOMElement();
	});
});

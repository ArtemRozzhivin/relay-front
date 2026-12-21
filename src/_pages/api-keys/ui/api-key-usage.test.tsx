import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeyUsage } from './api-key-usage';

const BASE_URL = 'https://relay.example.test';

const EXAMPLE = [
	`curl "${BASE_URL}/jobs?limit=1" \\`,
	'  -H "Authorization: Bearer $RELAY_API_KEY"',
].join('\n');

describe('ApiKeyUsage', () => {
	it('WHEN another base URL is configured THEN the address, the example and the reference link all use it', () => {
		renderWithProviders(<ApiKeyUsage baseUrl={BASE_URL} />);

		expect(screen.getByText(BASE_URL)).toBeInTheDocument();
		expect(screen.getByText(/^curl /).textContent).toBe(EXAMPLE);
		const reference = screen.getByRole('link', { name: /API reference/ });
		expect(reference).toHaveAttribute('href', `${BASE_URL}/docs`);
		expect(reference).toHaveAttribute('target', '_blank');
		expect(reference).toHaveAttribute('rel', 'noopener noreferrer');
		expect(reference).toHaveAttribute('data-slot', 'text-link');
		expect(reference).toHaveAccessibleName(
			'API reference (opens in a new tab)',
		);
	});

	it('WHEN the code samples overflow a narrow screen THEN each is a named region the keyboard can reach and scroll', () => {
		renderWithProviders(<ApiKeyUsage baseUrl={BASE_URL} />);

		for (const name of ['Authorization header', 'Example request']) {
			expect(screen.getByRole('region', { name })).toHaveAttribute(
				'tabindex',
				'0',
			);
		}
		expect(
			screen.getByRole('region', { name: 'Example request' }),
		).toHaveTextContent(/^curl /);
	});

	it('WHEN "Copy example" is pressed THEN the clipboard gets the example, with the placeholder instead of a key', async () => {
		const user = userEvent.setup();
		renderWithProviders(<ApiKeyUsage baseUrl={BASE_URL} />);

		await user.click(screen.getByRole('button', { name: 'Copy example' }));

		await expect(navigator.clipboard.readText()).resolves.toBe(EXAMPLE);
		expect(screen.getByRole('status')).toHaveTextContent('Copied');
	});
});

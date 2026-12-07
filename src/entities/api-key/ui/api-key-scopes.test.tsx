import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeyScopes } from './api-key-scopes';

function shownScopes(): string[] {
	const list = screen.getByRole('list', { name: 'Scopes' });
	return within(list)
		.getAllByRole('listitem')
		.map((item) => item.textContent ?? '');
}

describe('ApiKeyScopes', () => {
	it('WHEN a key has both scopes THEN Read and Write are listed', () => {
		renderWithProviders(<ApiKeyScopes scopes={['read', 'write']} />);

		expect(shownScopes()).toStrictEqual(['Read', 'Write']);
	});

	it('WHEN a key has one scope THEN only that one is listed', () => {
		renderWithProviders(<ApiKeyScopes scopes={['write']} />);

		expect(shownScopes()).toStrictEqual(['Write']);
	});

	it('WHEN the scopes come in another order or twice THEN each shows once, read before write', () => {
		renderWithProviders(<ApiKeyScopes scopes={['write', 'read', 'write']} />);

		expect(shownScopes()).toStrictEqual(['Read', 'Write']);
	});
});

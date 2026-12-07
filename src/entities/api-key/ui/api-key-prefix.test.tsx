import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeyPrefix } from './api-key-prefix';

describe('ApiKeyPrefix', () => {
	it('WHEN a key’s prefix is shown THEN it reads relay_AbC123… in a monospace face', () => {
		renderWithProviders(<ApiKeyPrefix prefix="relay_AbC123" />);

		const prefix = screen.getByText('relay_AbC123…');
		expect(prefix).toHaveClass('font-mono');
	});
});

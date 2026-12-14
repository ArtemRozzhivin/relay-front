import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { formatDate } from '@/shared/lib';

import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeyCreated } from './api-key-created';

const CREATED_AT = '2026-12-05T08:00:00.000Z';

describe('ApiKeyCreated', () => {
	it('WHEN a key’s creation is shown THEN it reads the day, with the exact moment in datetime', () => {
		renderWithProviders(<ApiKeyCreated createdAt={CREATED_AT} />);

		const when = screen.getByText(formatDate(CREATED_AT));
		expect(when.tagName).toBe('TIME');
		expect(when).toHaveAttribute('datetime', CREATED_AT);
	});
});

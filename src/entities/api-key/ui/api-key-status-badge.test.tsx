import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { formatDate } from '@/shared/lib';

import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeyStatusBadge } from './api-key-status-badge';

const REVOKED_AT = '2026-12-02T12:00:00.000Z';

describe('ApiKeyStatusBadge', () => {
	it('WHEN revokedAt is null THEN the key is shown Active', () => {
		renderWithProviders(<ApiKeyStatusBadge revokedAt={null} />);

		expect(screen.getByText('Active')).toHaveAttribute('data-tone', 'done');
		expect(screen.queryByText('Revoked')).not.toBeInTheDocument();
	});

	it('WHEN revokedAt is set THEN the key is shown Revoked, with the day it was revoked', () => {
		renderWithProviders(<ApiKeyStatusBadge revokedAt={REVOKED_AT} />);

		expect(screen.getByText('Revoked')).toHaveAttribute(
			'data-tone',
			'cancelled',
		);
		const when = screen.getByText(formatDate(REVOKED_AT));
		expect(when.tagName).toBe('TIME');
		expect(when).toHaveAttribute('datetime', REVOKED_AT);
		expect(screen.queryByText('Active')).not.toBeInTheDocument();
	});
});

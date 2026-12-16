import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';
import { formatDate } from '@/shared/lib';

import { renderWithProviders } from '@/__tests__/test-utils';

import { ApiKeyStatusBadge } from './api-key-status-badge';

const REVOKED_AT = '2026-12-02T12:00:00.000Z';
const DISABLED_AT = '2026-12-10T09:00:00.000Z';

describe('ApiKeyStatusBadge', () => {
	it('WHEN revokedAt and disabledAt are null THEN the key is shown Active', () => {
		renderWithProviders(
			<ApiKeyStatusBadge revokedAt={null} disabledAt={null} />,
		);

		expect(screen.getByText('Active')).toHaveAttribute('data-tone', 'done');
		expect(screen.queryByText('Revoked')).not.toBeInTheDocument();
		expect(screen.queryByText('Off on your plan')).not.toBeInTheDocument();
	});

	it('WHEN revokedAt is set THEN the key is shown Revoked, with the day it was revoked', () => {
		renderWithProviders(
			<ApiKeyStatusBadge revokedAt={REVOKED_AT} disabledAt={null} />,
		);

		expect(screen.getByText('Revoked')).toHaveAttribute(
			'data-tone',
			'cancelled',
		);
		const when = screen.getByText(formatDate(REVOKED_AT));
		expect(when.tagName).toBe('TIME');
		expect(when).toHaveAttribute('datetime', REVOKED_AT);
		expect(screen.queryByText('Active')).not.toBeInTheDocument();
	});

	it('WHEN a key a downgrade switched off is revoked THEN it is shown Revoked, not off', () => {
		renderWithProviders(
			<ApiKeyStatusBadge
				revokedAt={REVOKED_AT}
				disabledAt={DISABLED_AT}
				offersUpgrade
			/>,
		);

		expect(screen.getByText('Revoked')).toBeInTheDocument();
		expect(screen.queryByText('Off on your plan')).not.toBeInTheDocument();
		expect(screen.queryByRole('link')).not.toBeInTheDocument();
	});

	it('WHEN only disabledAt is set and an upgrade is offered THEN the key is shown off on the plan, with "upgrade to use it" linking to billing', () => {
		renderWithProviders(
			<ApiKeyStatusBadge
				revokedAt={null}
				disabledAt={DISABLED_AT}
				offersUpgrade
			/>,
		);

		expect(screen.getByText('Off on your plan')).toHaveAttribute(
			'data-tone',
			'neutral',
		);
		expect(
			screen.getByRole('link', { name: 'upgrade to use it' }),
		).toHaveAttribute('href', ROUTING_PATH.SETTINGS.BILLING);
		expect(screen.queryByText('Active')).not.toBeInTheDocument();
	});

	it('WHEN only disabledAt is set and no upgrade is offered THEN the key is shown off on the plan, with no link', () => {
		renderWithProviders(
			<ApiKeyStatusBadge revokedAt={null} disabledAt={DISABLED_AT} />,
		);

		expect(screen.getByText('Off on your plan')).toBeInTheDocument();
		expect(screen.queryByRole('link')).not.toBeInTheDocument();
	});
});

import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { initialSessionState, type SessionEndReason } from '@/entities/session';

import { ROUTING_PATH, SESSION_ENDED_MESSAGE } from '@/shared/config';

import { renderWithProviders } from '@/__tests__/test-utils';

import { LoginPage } from './login';

vi.mock('next/navigation', () => ({
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

function renderPage({
	endReason = null,
	next,
}: { endReason?: SessionEndReason | null; next?: string } = {}) {
	return renderWithProviders(<LoginPage />, {
		preloadedState: {
			session: { ...initialSessionState, status: 'signed-out', endReason },
		},
		searchParams: next === undefined ? undefined : { next },
	});
}

describe('LoginPage', () => {
	it('WHEN a visitor opens it THEN the heading, the form and a link to register', () => {
		renderPage();

		expect(
			screen.getByRole('heading', { level: 1, name: 'Sign in' }),
		).toBeVisible();
		expect(screen.getByLabelText('Email')).toBeVisible();
		expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute(
			'href',
			'/register',
		);
	});

	it('WHEN the session ended (expired) THEN the session-ended message shows', () => {
		renderPage({ endReason: 'expired' });

		expect(screen.getByRole('status')).toHaveTextContent(
			'Your session has ended. Please sign in again.',
		);
	});

	it.each([
		['the user signed out in another tab', 'signed-out-elsewhere' as const],
		['nobody was signed in', null],
	])('WHEN %s THEN no message', (_label, endReason) => {
		renderPage({ endReason });

		expect(screen.queryByText(SESSION_ENDED_MESSAGE)).not.toBeInTheDocument();
		expect(screen.queryByRole('status')).not.toBeInTheDocument();
	});

	it('WHEN next is set THEN the register link keeps it', () => {
		renderPage({ next: `${ROUTING_PATH.JOBS}?status=FAILED` });

		expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute(
			'href',
			'/register?next=%2Fjobs%3Fstatus%3DFAILED',
		);
	});

	it.each([
		['a protocol-relative URL', '//evil.com'],
		['an absolute URL', 'https://evil.com'],
	])('WHEN next is %s THEN the register link drops it', (_label, next) => {
		renderPage({ next });

		expect(screen.getByRole('link', { name: 'Create one' })).toHaveAttribute(
			'href',
			'/register',
		);
	});
});

import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	INCOMPLETE_SIGN_OUT_MESSAGE,
	UNREVOKED_SIGN_OUT_MESSAGE,
} from '../config';
import {
	INCOMPLETE_SIGN_OUT_KEY,
	recordSignOutOutcome,
} from '../model/incomplete-sign-out';
import { IncompleteSignOutNotice } from './incomplete-sign-out-notice';

const SIGNED_OUT = { cookieCleared: true, revoked: true };
const COOKIE_KEPT = { cookieCleared: false, revoked: false };
const NOT_REVOKED = { cookieCleared: true, revoked: false };

// A fresh copy of the feature's modules, as a full page load evaluates them.
async function reload() {
	vi.resetModules();
	const model = await import('../model/incomplete-sign-out');
	const ui = await import('./incomplete-sign-out-notice');
	return { ...model, ...ui };
}

afterEach(() => {
	vi.restoreAllMocks();
	recordSignOutOutcome(SIGNED_OUT);
	window.sessionStorage.clear();
});

describe('IncompleteSignOutNotice', () => {
	it('WHEN no sign-out happened in this tab THEN nothing shows', () => {
		render(<IncompleteSignOutNotice />);

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the last sign-out cleared the cookie THEN nothing shows', () => {
		recordSignOutOutcome(SIGNED_OUT);

		render(<IncompleteSignOutNotice />);

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it("WHEN the last sign-out cleared the cookie but didn't revoke the other sessions THEN the other-devices warning shows", () => {
		recordSignOutOutcome({ cookieCleared: true, revoked: false });

		render(<IncompleteSignOutNotice />);

		expect(screen.getByRole('alert')).toHaveTextContent(
			UNREVOKED_SIGN_OUT_MESSAGE,
		);
	});

	it("WHEN the last sign-out couldn't clear the cookie THEN the warning shows, and stays", () => {
		recordSignOutOutcome(COOKIE_KEPT);

		render(<IncompleteSignOutNotice />);

		expect(screen.getByRole('alert')).toHaveTextContent(
			"We couldn't finish signing you out on this device. Reconnect and sign out again.",
		);
	});

	it('WHEN the page is opened again after showing the warning THEN it shows no more', () => {
		recordSignOutOutcome(COOKIE_KEPT);
		const first = render(<IncompleteSignOutNotice />);
		expect(screen.getByRole('alert')).toBeVisible();
		first.unmount();

		render(<IncompleteSignOutNotice />);

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN a failed sign-out is followed by one that cleared the cookie THEN nothing shows', () => {
		recordSignOutOutcome(COOKIE_KEPT);
		recordSignOutOutcome(SIGNED_OUT);

		render(<IncompleteSignOutNotice />);

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the outcome arrives after the page is already shown THEN the warning appears', () => {
		render(<IncompleteSignOutNotice />);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();

		act(() => recordSignOutOutcome(COOKIE_KEPT));

		expect(screen.getByRole('alert')).toHaveTextContent(
			INCOMPLETE_SIGN_OUT_MESSAGE,
		);
	});

	it.each([
		['cookie', COOKIE_KEPT],
		['revocation', NOT_REVOKED],
	] as const)(
		"WHEN an outcome is recorded THEN sessionStorage holds its kind alone, '%s', under one key",
		(kind, outcome) => {
			recordSignOutOutcome(outcome);

			expect(window.sessionStorage.length).toBe(1);
			expect(
				JSON.parse(
					window.sessionStorage.getItem(INCOMPLETE_SIGN_OUT_KEY) ?? '',
				),
			).toBe(kind);
		},
	);

	it('WHEN a sign-out clears the cookie and revokes THEN nothing is kept in sessionStorage', () => {
		recordSignOutOutcome(COOKIE_KEPT);
		recordSignOutOutcome(SIGNED_OUT);

		expect(window.sessionStorage.length).toBe(0);
	});

	it('WHEN the tab reloads before any page showed the warning THEN it shows after the reload, its key is removed, and the next mount shows nothing', async () => {
		recordSignOutOutcome(COOKIE_KEPT);

		const after = await reload();
		const first = render(<after.IncompleteSignOutNotice />);

		expect(screen.getByRole('alert')).toHaveTextContent(
			INCOMPLETE_SIGN_OUT_MESSAGE,
		);
		expect(window.sessionStorage.getItem(INCOMPLETE_SIGN_OUT_KEY)).toBeNull();
		first.unmount();

		render(<after.IncompleteSignOutNotice />);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('WHEN the build before stored the warning as plain text THEN it still shows after the reload', async () => {
		window.sessionStorage.setItem(INCOMPLETE_SIGN_OUT_KEY, 'cookie');

		const after = await reload();
		render(<after.IncompleteSignOutNotice />);

		expect(screen.getByRole('alert')).toHaveTextContent(
			INCOMPLETE_SIGN_OUT_MESSAGE,
		);
	});

	it('WHEN the tab reloads after the warning was shown THEN nothing shows', async () => {
		recordSignOutOutcome(COOKIE_KEPT);
		render(<IncompleteSignOutNotice />).unmount();

		const after = await reload();
		render(<after.IncompleteSignOutNotice />);

		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it.each([
		[
			'any access to it throws (blocked storage)',
			() =>
				vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
					throw new DOMException('denied', 'SecurityError');
				}),
		],
		[
			'a write throws (private mode, a full quota)',
			() =>
				// Its own prototype: the global Storage can be Node's, not jsdom's.
				vi
					.spyOn(
						Object.getPrototypeOf(window.sessionStorage) as Storage,
						'setItem',
					)
					.mockImplementation(() => {
						throw new DOMException('full', 'QuotaExceededError');
					}),
		],
	])(
		'WHEN sessionStorage %s THEN the warning still shows, from memory',
		async (_label, breakStorage) => {
			breakStorage();
			const page = await reload();

			act(() => page.recordSignOutOutcome(COOKIE_KEPT));
			render(<page.IncompleteSignOutNotice />);

			expect(screen.getByRole('alert')).toHaveTextContent(
				INCOMPLETE_SIGN_OUT_MESSAGE,
			);
		},
	);

	it('WHEN React Strict Mode mounts it twice THEN the warning still shows', () => {
		recordSignOutOutcome(COOKIE_KEPT);

		render(<IncompleteSignOutNotice />, { reactStrictMode: true });

		expect(screen.getByRole('alert')).toHaveTextContent(
			INCOMPLETE_SIGN_OUT_MESSAGE,
		);
	});
});

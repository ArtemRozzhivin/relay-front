import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import {
	INCOMPLETE_SIGN_OUT_MESSAGE,
	UNREVOKED_SIGN_OUT_MESSAGE,
} from '../config';
import { recordSignOutOutcome } from '../model/incomplete-sign-out';
import { IncompleteSignOutNotice } from './incomplete-sign-out-notice';

const SIGNED_OUT = { cookieCleared: true, revoked: true };
const COOKIE_KEPT = { cookieCleared: false, revoked: false };

afterEach(() => {
	recordSignOutOutcome(SIGNED_OUT);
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

	it('WHEN React Strict Mode mounts it twice THEN the warning still shows', () => {
		recordSignOutOutcome(COOKIE_KEPT);

		render(<IncompleteSignOutNotice />, { reactStrictMode: true });

		expect(screen.getByRole('alert')).toHaveTextContent(
			INCOMPLETE_SIGN_OUT_MESSAGE,
		);
	});
});

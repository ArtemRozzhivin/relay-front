import type { Dispatch } from '@reduxjs/toolkit';
import { describe, expect, it } from 'vitest';

import { getAccessToken, setAccessToken } from './access-token';
import { endSessionHere, sessionEnded } from './session-events';

describe('sessionEnded', () => {
	it('WHEN created with a reason THEN it is a plain action the session slice can match', () => {
		const action = sessionEnded({ reason: 'signed-out-elsewhere' });

		expect(action).toStrictEqual({
			type: 'session/sessionEnded',
			payload: { reason: 'signed-out-elsewhere' },
		});
		expect(sessionEnded.match(action)).toBe(true);
	});
});

describe('endSessionHere', () => {
	it('WHEN the session ends in this tab THEN the holder is empty before sessionEnded is dispatched with the reason', () => {
		setAccessToken('header.payload.signature');
		const dispatched: { action: unknown; held: string | null }[] = [];
		const dispatch: Dispatch = (action) => {
			dispatched.push({ action, held: getAccessToken() });
			return action;
		};

		endSessionHere(dispatch, 'expired');

		expect(dispatched).toStrictEqual([
			{ action: sessionEnded({ reason: 'expired' }), held: null },
		]);
	});
});

import { describe, expect, it } from 'vitest';

import { sessionEnded } from './session-events';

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

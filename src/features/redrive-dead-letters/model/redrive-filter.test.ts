import { describe, expect, it } from 'vitest';

import { type RedriveFilter, redriveFilterKey } from './redrive-filter';

const EVERY_FIELD: Required<RedriveFilter> = {
	type: 'image.process',
	errorCode: 'DELIVERY_ABANDONED',
	deadLetteredFrom: '2026-12-01T00:00:00.000Z',
	deadLetteredTo: '2026-12-07T09:59:50.000Z',
};

const OTHER_VALUES: Required<RedriveFilter> = {
	type: 'import.csv',
	errorCode: 'TERMINAL_FAILURE',
	deadLetteredFrom: '2026-11-01T00:00:00.000Z',
	deadLetteredTo: '2026-12-06T00:00:00.000Z',
};

const FIELDS = Object.keys(EVERY_FIELD) as Array<keyof RedriveFilter>;

describe('redriveFilterKey', () => {
	it('WHEN two filters hold the same values THEN their keys match, whatever the key order', () => {
		expect(
			redriveFilterKey({ type: 'MOCK', errorCode: 'TERMINAL_FAILURE' }),
		).toBe(redriveFilterKey({ errorCode: 'TERMINAL_FAILURE', type: 'MOCK' }));
	});

	it.each(FIELDS)('WHEN only %s differs THEN the keys differ', (field) => {
		expect(
			redriveFilterKey({ ...EVERY_FIELD, [field]: OTHER_VALUES[field] }),
		).not.toBe(redriveFilterKey(EVERY_FIELD));
	});

	it.each(FIELDS.filter((field) => field !== 'errorCode'))(
		'WHEN only %s is left out THEN the keys differ',
		(field) => {
			const filter: RedriveFilter = { ...EVERY_FIELD, [field]: undefined };

			expect(redriveFilterKey(filter)).not.toBe(redriveFilterKey(EVERY_FIELD));
		},
	);
});

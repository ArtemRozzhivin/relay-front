import { describe, expect, it } from 'vitest';

import { outcomeMessage, type SendOutcome } from './outcome-message';

const refusedForCap = (message: string): SendOutcome => ({
	action: 'images',
	sentProducts: 50,
	jobs: 1,
	failure: { kind: 'cap', message },
	unsent: 10,
	alreadyDone: 0,
	withoutImage: 0,
	onTheirWay: 0,
	unsettled: 0,
	overAllowance: 0,
	overBatchCap: 0,
	photoResets: 0,
	answerId: 1,
});

const UNSENT =
	'10 products weren’t sent and stay selected: send them when some of those jobs finish.';

describe('outcomeMessage', () => {
	it.each([
		[
			'ends without a period THEN it gets one',
			'At most 50 image.process jobs can be unfinished at once; send this one when one of them finishes',
			'At most 50 image.process jobs can be unfinished at once; send this one when one of them finishes.',
		],
		[
			'already ends a sentence THEN it is kept as it is',
			'Too many unfinished jobs.',
			'Too many unfinished jobs.',
		],
		[
			'is empty THEN the shared copy shows',
			'',
			'Too many jobs of this type are unfinished. Try again when one of them finishes.',
		],
	])(
		'WHEN Relay refuses a batch for its cap and its message %s, before the next sentence',
		(_, message, shown) => {
			expect(outcomeMessage(refusedForCap(message))).toBe(
				`Image processing started for 50 products in 1 job. ${shown} ${UNSENT}`,
			);
		},
	);
});

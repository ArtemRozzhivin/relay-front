import { describe, expect, it } from 'vitest';

import { allowanceView } from './allowance-view';

describe('allowanceView', () => {
	it('WHEN usage is under the limit THEN it reads "{used} of {limit}" and is not over', () => {
		expect(allowanceView(312, 500)).toStrictEqual({
			used: '312',
			ofLimit: 'of 500',
			amount: '312 of 500',
			isOver: false,
		});
	});

	it('WHEN usage is at the limit THEN it is not over yet', () => {
		expect(allowanceView(500, 500).isOver).toBe(false);
	});

	it('WHEN usage is past the limit, as after a downgrade THEN the numbers stay true and it is over', () => {
		expect(allowanceView(3000, 500)).toStrictEqual({
			used: '3,000',
			ofLimit: 'of 500',
			amount: '3,000 of 500',
			isOver: true,
		});
	});
});

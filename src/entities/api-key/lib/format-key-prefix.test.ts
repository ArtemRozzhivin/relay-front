import { describe, expect, it } from 'vitest';

import { formatKeyPrefix } from './format-key-prefix';

describe('formatKeyPrefix — KEYS-01', () => {
	it('WHEN a key’s prefix is shown THEN it ends in an ellipsis', () => {
		expect(formatKeyPrefix('relay_AbC123')).toBe('relay_AbC123…');
	});
});

import { describe, expect, it } from 'vitest';

import { API_KEY_SCOPES } from '../model/api-key';
import {
	API_KEY_SCOPE_DESCRIPTIONS,
	API_KEY_SCOPE_LABELS,
} from './api-key-scopes';

describe('API key scope copy — KEYS-06', () => {
	it('WHEN every scope is offered THEN each has a label and a description', () => {
		expect(API_KEY_SCOPES).toStrictEqual(['read', 'write']);

		for (const scope of API_KEY_SCOPES) {
			expect(API_KEY_SCOPE_LABELS[scope]).not.toBe('');
			expect(API_KEY_SCOPE_DESCRIPTIONS[scope]).not.toBe('');
		}
	});

	it('WHEN the scopes are described THEN read names the GETs and write the POSTs', () => {
		expect(API_KEY_SCOPE_DESCRIPTIONS.read).toContain('GET');
		expect(API_KEY_SCOPE_DESCRIPTIONS.write).toContain('POST');
	});
});

import { describe, expect, it } from 'vitest';

import { BADGE_TONES } from '@/shared/ui';

import { JOB_STATUSES } from '../model/job-status';
import { JOB_TYPES } from '../model/job-type';
import {
	JOB_DISPLAY_STATE_TONES,
	JOB_DISPLAY_STATES,
	JOB_STATUS_LABELS,
	JOB_TYPE_LABELS,
} from './job-labels';

describe('job labels — X-FMT-02, U9b', () => {
	it('WHEN every job type is labelled THEN the names are the U9b ones', () => {
		expect(JOB_TYPES.map((type) => JOB_TYPE_LABELS[type])).toStrictEqual([
			'Mock job',
			'Charge',
			'Import',
			'Images',
			'AI enrichment',
			'Summary',
		]);
	});

	it('WHEN a status is labelled for a filter THEN it uses the UI name, never the API word', () => {
		expect(
			JOB_STATUSES.map((status) => JOB_STATUS_LABELS[status]),
		).toStrictEqual(['Waiting', 'Running', 'Done', 'Failed', 'Cancelled']);
	});

	it('WHEN any display state is shown THEN its tone is one of the badge tones', () => {
		for (const state of JOB_DISPLAY_STATES) {
			expect(BADGE_TONES).toContain(JOB_DISPLAY_STATE_TONES[state]);
		}
	});
});

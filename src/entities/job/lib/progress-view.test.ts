import { describe, expect, it } from 'vitest';

import { progressView, reportsProgress } from './progress-view';

type Input = Parameters<typeof progressView>[0];

describe('progressView — X-PROG-01, docs/relay/domain.md § Progress', () => {
	it('WHEN there is no report yet THEN no bar', () => {
		expect(
			progressView({ type: 'ai.enrich', status: 'RUNNING', progress: null }),
		).toStrictEqual({ kind: 'none' });
	});

	it('WHEN total is present THEN a determinate bar of processed / total', () => {
		expect(
			progressView({
				type: 'MOCK',
				status: 'RUNNING',
				progress: { processed: 3, total: 10 },
			}),
		).toStrictEqual({
			kind: 'determinate',
			processed: 3,
			total: 10,
			value: 30,
			label: '3 of 10',
			message: null,
		});
	});

	it('WHEN an ai.enrich batch jumps from no report to its total THEN the bar is full', () => {
		const view = progressView({
			type: 'ai.enrich',
			status: 'RUNNING',
			progress: { processed: 20, total: 20 },
		});

		expect(view).toMatchObject({ kind: 'determinate', value: 100 });
	});

	it('WHEN a running import reports no total THEN an indeterminate bar and "{processed} rows read"', () => {
		expect(
			progressView({
				type: 'import.csv',
				status: 'RUNNING',
				progress: { processed: 3200 },
			}),
		).toStrictEqual({
			kind: 'indeterminate',
			processed: 3200,
			label: '3,200 rows read',
			message: null,
		});
	});

	it('WHEN a cancelled import kept its progress THEN "Stopped at {processed} rows read", with no moving bar', () => {
		expect(
			progressView({
				type: 'import.csv',
				status: 'CANCELLED',
				progress: { processed: 3200 },
			}),
		).toMatchObject({ kind: 'count', label: 'Stopped at 3,200 rows read' });
	});

	it('WHEN a cancelled job with a total kept its progress THEN the bar stays where it stopped', () => {
		expect(
			progressView({
				type: 'MOCK',
				status: 'CANCELLED',
				progress: { processed: 3, total: 10 },
			}),
		).toMatchObject({
			kind: 'determinate',
			value: 30,
			label: 'Stopped at 3 of 10',
		});
	});

	it('WHEN a failed job kept its progress THEN it reads where it stopped, as a cancelled one does', () => {
		expect(
			progressView({
				type: 'MOCK',
				status: 'DEAD_LETTERED',
				progress: { processed: 4, total: 10 },
			}),
		).toMatchObject({ kind: 'determinate', label: 'Stopped at 4 of 10' });
		expect(
			progressView({
				type: 'import.csv',
				status: 'DEAD_LETTERED',
				progress: { processed: 1 },
			}),
		).toMatchObject({ kind: 'count', label: 'Stopped at 1 row read' });
	});

	it('WHEN a succeeded import has no total THEN the count alone, with no moving bar', () => {
		expect(
			progressView({
				type: 'import.csv',
				status: 'SUCCEEDED',
				progress: { processed: 1001 },
			}),
		).toMatchObject({ kind: 'count', label: '1,001 rows read' });
	});

	it('WHEN an import has read one row THEN "1 row read"', () => {
		expect(
			progressView({
				type: 'import.csv',
				status: 'SUCCEEDED',
				progress: { processed: 1 },
			}),
		).toMatchObject({ kind: 'count', label: '1 row read' });
	});

	it.each<[Input['progress'], number]>([
		[{ processed: 2, total: 3 }, 66],
		[{ processed: 12, total: 10 }, 100],
		[{ processed: 0, total: 0 }, 0],
	])(
		'WHEN progress is %o THEN the bar value is %i (rounded down, clamped)',
		(progress, value) => {
			expect(
				progressView({ type: 'image.process', status: 'RUNNING', progress }),
			).toMatchObject({ kind: 'determinate', value });
		},
	);

	it('WHEN the handler sent a message THEN it is passed on', () => {
		expect(
			progressView({
				type: 'MOCK',
				status: 'RUNNING',
				progress: { processed: 1, total: 2, message: 'Step 1' },
			}),
		).toMatchObject({ message: 'Step 1' });
	});
});

describe('reportsProgress', () => {
	it.each(['import.csv', 'ai.enrich', 'image.process', 'MOCK'] as const)(
		'WHEN the type is %s THEN it reports progress',
		(type) => {
			expect(reportsProgress(type)).toBe(true);
		},
	);

	it.each(['CHARGE', 'pipeline.finalize'] as const)(
		'WHEN the type is %s THEN it never reports progress',
		(type) => {
			expect(reportsProgress(type)).toBe(false);
		},
	);
});

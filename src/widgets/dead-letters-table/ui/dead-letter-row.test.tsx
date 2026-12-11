import type { JSX } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { AttemptsLabel, type Job } from '@/entities/job';

import { EmptyState, Text } from '@/shared/ui';

import { job, jobError } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { DeadLettersTable } from './dead-letters-table';

vi.mock('@/entities/job', async (importOriginal) => {
	const original = await importOriginal<typeof import('@/entities/job')>();
	return { ...original, AttemptsLabel: vi.fn(original.AttemptsLabel) };
});

const rowsRendered = (): string[] =>
	vi
		.mocked(AttemptsLabel)
		.mock.calls.map(([{ job: shown }]) => (shown as Job).id);

const warnEveryRetry = (): JSX.Element => <Text>Check first.</Text>;

function deadLetter(): Job {
	return job({
		status: 'DEAD_LETTERED',
		error: jobError('ATTEMPTS_EXHAUSTED', { attempt: 5 }),
	});
}

function Table({ items }: { items: Job[] }): JSX.Element {
	return (
		<DeadLettersTable
			items={items}
			emptyState={<EmptyState title="Nothing failed" />}
			retryWarning={warnEveryRetry}
		/>
	);
}

describe('DeadLetterRow', () => {
	it('WHEN one row of the list is replaced THEN that row renders again and the others do not, retry warnings included', () => {
		const items = [deadLetter(), deadLetter(), deadLetter()];
		const { rerender } = renderWithProviders(<Table items={items} />);
		vi.mocked(AttemptsLabel).mockClear();

		const changed = { ...items[1], attempts: 4 } as Job;
		rerender(<Table items={[items[0], changed, items[2]]} />);

		expect(new Set(rowsRendered())).toStrictEqual(new Set([changed.id]));
	});
});

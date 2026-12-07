import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import type { PipelineStatus } from '../model/pipeline-status';
import { PipelineStatusBadge } from './pipeline-status-badge';

describe('PipelineStatusBadge', () => {
	it.each<[PipelineStatus, string, string]>([
		['RUNNING', 'Running', 'running'],
		['COMPLETED', 'Completed', 'done'],
		['COMPLETED_WITH_ERRORS', 'Completed with errors', 'completed-with-errors'],
		['FAILED', 'Failed', 'failed'],
	])(
		'WHEN the pipeline is %s THEN the badge reads "%s" in the %s tone, with its icon',
		(status, label, tone) => {
			renderWithProviders(<PipelineStatusBadge status={status} />);

			const badge = screen.getByText(label);
			expect(badge).toHaveAttribute('data-tone', tone);
			expect(badge.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
		},
	);

	it('WHEN the API sends a status this app doesn’t know THEN the badge shows it as it is, in the neutral tone', () => {
		renderWithProviders(
			<PipelineStatusBadge status={'PAUSED' as PipelineStatus} />,
		);

		expect(screen.getByText('PAUSED')).toHaveAttribute('data-tone', 'neutral');
	});

	it('WHEN given a className THEN the badge keeps its tone and adds the class', () => {
		renderWithProviders(
			<PipelineStatusBadge status="RUNNING" className="ml-2" />,
		);

		const badge = screen.getByText('Running');
		expect(badge).toHaveClass('ml-2', 'bg-status-running');
	});
});

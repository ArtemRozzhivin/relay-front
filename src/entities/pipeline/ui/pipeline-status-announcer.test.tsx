import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/__tests__/test-utils';

import { PipelineStatusAnnouncer } from './pipeline-status-announcer';

describe('PipelineStatusAnnouncer', () => {
	it('WHEN a running pipeline finishes with errors THEN "Pipeline status: Completed with errors" is announced, and nothing before', () => {
		const { rerender } = renderWithProviders(
			<PipelineStatusAnnouncer status="RUNNING" />,
		);
		expect(screen.getByRole('status')).toBeEmptyDOMElement();

		rerender(<PipelineStatusAnnouncer status="COMPLETED_WITH_ERRORS" />);

		expect(screen.getByRole('status')).toHaveTextContent(
			'Pipeline status: Completed with errors',
		);
	});
});

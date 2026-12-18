import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { PipelineJobCounts } from '@/entities/pipeline';

import { pipeline } from '@/__tests__/fixtures';
import { renderWithProviders } from '@/__tests__/test-utils';

import { PipelineBatchStage } from './pipeline-batch-stage';

function running(jobs: PipelineJobCounts) {
	return pipeline({ status: 'RUNNING', jobs });
}

describe('PipelineBatchStage', () => {
	it('WHEN batches are going THEN the stage shows its badge, its bar and its batch counts', () => {
		const { container } = renderWithProviders(
			<PipelineBatchStage
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': {
						SUCCEEDED: 11,
						DEAD_LETTERED: 1,
						RUNNING: 2,
						QUEUED: 36,
					},
				})}
				stage="enrich"
			/>,
		);

		expect(
			screen.getByRole('progressbar', { name: 'AI enrichment progress' }),
		).toHaveAttribute('aria-valuetext', '12 of 50 batches done, 1 failed');
		expect(container).toHaveTextContent(
			/^Running12 of 50 batches done, 1 failed$/,
		);
	});

	it('WHEN every batch of a finished pipeline is done THEN the stage reads Done with a full bar', () => {
		const { container } = renderWithProviders(
			<PipelineBatchStage
				pipeline={pipeline({ status: 'COMPLETED' })}
				stage="images"
			/>,
		);

		expect(
			screen.getByRole('progressbar', { name: 'Images progress' }),
		).toHaveAttribute('aria-valuenow', '100');
		expect(container).toHaveTextContent(/^Done3 of 3 batches done$/);
	});

	it('WHEN image batches still hand on AI batches THEN AI enrichment shows the running count with no bar', () => {
		const { container } = renderWithProviders(
			<PipelineBatchStage
				pipeline={running({
					'import.csv': { SUCCEEDED: 1 },
					'ai.enrich': { SUCCEEDED: 4 },
					'image.process': { SUCCEEDED: 1, RUNNING: 1 },
				})}
				stage="enrich"
			/>,
		);

		expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		expect(container).toHaveTextContent(/^Running4 batches done so far$/);
	});

	it.each([
		[
			'the import still runs',
			running({ 'import.csv': { RUNNING: 1 } }),
			'images' as const,
			'Waiting',
		],
		[
			'images are made before any AI batch',
			running({
				'import.csv': { SUCCEEDED: 1 },
				'image.process': { RUNNING: 2 },
			}),
			'enrich' as const,
			'Waiting',
		],
		[
			'no product needed images',
			running({ 'import.csv': { SUCCEEDED: 1 }, 'ai.enrich': { QUEUED: 2 } }),
			'images' as const,
			'Nothing to do',
		],
		[
			'the import failed',
			pipeline({ status: 'FAILED' }),
			'enrich' as const,
			'Not started',
		],
	])(
		'WHEN %s THEN the stage shows its badge alone, without the longer note its page gives',
		(_case, subject, stage, badge) => {
			const { container } = renderWithProviders(
				<PipelineBatchStage pipeline={subject} stage={stage} />,
			);

			expect(container).toHaveTextContent(new RegExp(`^${badge}$`));
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		},
	);
});

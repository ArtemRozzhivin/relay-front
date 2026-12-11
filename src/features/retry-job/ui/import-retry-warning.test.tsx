import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ROUTING_PATH } from '@/shared/config';

import { ImportRetryWarning } from './import-retry-warning';

describe('ImportRetryWarning', () => {
	it.each([
		[
			'pipeline-failed',
			"This import's pipeline failed, so retrying saves the products but starts no batches. Start a new import instead.",
		],
		[
			'pipeline-may-have-failed',
			"If this import's pipeline failed, retrying saves the products but starts no batches. Start a new import instead.",
		],
	] as const)(
		'WHEN the warning is %s THEN it says so and links to a new import',
		(kind, text) => {
			const { container } = render(<ImportRetryWarning kind={kind} />);

			expect(container).toHaveTextContent(text);
			expect(
				screen.getByRole('link', { name: 'Start a new import' }),
			).toHaveAttribute('href', ROUTING_PATH.IMPORTS.NEW);
		},
	);
});

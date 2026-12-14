import { renderToStaticMarkup } from 'react-dom/server';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { watchLiveRegions } from '@/__tests__/live-region';

import { LoadingAnnouncer } from './loading-announcer';

describe('LoadingAnnouncer', () => {
	it('WHEN it is rendered on the server THEN its status region is empty', () => {
		expect(
			renderToStaticMarkup(<LoadingAnnouncer label="Loading jobs…" />),
		).toBe('<span role="status" class="sr-only"></span>');
	});

	it('WHEN it mounts THEN the label is written into its status region once the region is in the page', () => {
		const regions = watchLiveRegions();

		render(<LoadingAnnouncer label="Loading jobs…" />);

		regions.expectReadOut(screen.getByRole('status'), 'Loading jobs…');
	});

	it('WHEN the label changes THEN the same status region reads the new one', () => {
		const { rerender } = render(<LoadingAnnouncer label="Loading jobs…" />);
		const status = screen.getByRole('status');

		rerender(<LoadingAnnouncer label="Loading products…" />);

		expect(screen.getByRole('status')).toBe(status);
		expect(status).toHaveTextContent('Loading products…');
	});
});

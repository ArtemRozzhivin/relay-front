import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StatusAnnouncer } from './status-announcer';

describe('StatusAnnouncer', () => {
	it('WHEN it first renders THEN its polite region is there and empty', () => {
		render(<StatusAnnouncer message="Job status: Running" />);

		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});

	it('WHEN it renders again with the same message THEN the region stays empty', () => {
		const { rerender } = render(
			<StatusAnnouncer message="Job status: Running" />,
		);

		rerender(<StatusAnnouncer message="Job status: Running" />);

		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});

	it('WHEN the message changes THEN the region holds the new one; WHEN it changes back THEN it holds that one', () => {
		const { rerender } = render(
			<StatusAnnouncer message="Job status: Running" />,
		);

		rerender(<StatusAnnouncer message="Job status: Done" />);
		expect(screen.getByRole('status')).toHaveTextContent('Job status: Done');

		rerender(<StatusAnnouncer message="Job status: Running" />);
		expect(screen.getByRole('status')).toHaveTextContent('Job status: Running');
	});
});

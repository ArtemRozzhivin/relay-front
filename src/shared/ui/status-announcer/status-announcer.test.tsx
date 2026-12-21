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

	it('WHEN the same message comes with a new messageKey THEN the region gets a new text node, so it is read out again', () => {
		const { rerender } = render(<StatusAnnouncer message="" messageKey={0} />);
		rerender(<StatusAnnouncer message="Nothing was sent." messageKey={1} />);
		const status = screen.getByRole('status');
		const changes = new MutationObserver(() => {});
		changes.observe(status, { childList: true, subtree: true });

		rerender(<StatusAnnouncer message="Nothing was sent." messageKey={2} />);

		expect(changes.takeRecords()).not.toHaveLength(0);
		expect(status).toHaveTextContent('Nothing was sent.');
		changes.disconnect();
	});

	it('WHEN the same message comes with the same messageKey THEN the region is left alone', () => {
		const { rerender } = render(<StatusAnnouncer message="" messageKey={0} />);
		rerender(<StatusAnnouncer message="Nothing was sent." messageKey={1} />);
		const status = screen.getByRole('status');
		const changes = new MutationObserver(() => {});
		changes.observe(status, { childList: true, subtree: true });

		rerender(<StatusAnnouncer message="Nothing was sent." messageKey={1} />);

		expect(changes.takeRecords()).toHaveLength(0);
		changes.disconnect();
	});
});

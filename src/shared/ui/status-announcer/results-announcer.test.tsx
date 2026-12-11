import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ResultsAnnouncer } from './results-announcer';

describe('ResultsAnnouncer', () => {
	it('WHEN the first results arrive THEN nothing is read out', () => {
		const { rerender } = render(
			<ResultsAnnouncer query="all" message={null} />,
		);

		rerender(<ResultsAnnouncer query="all" message="20 jobs shown." />);

		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});

	it('WHEN the query changes THEN the region empties while loading and then reads the new results', () => {
		const { rerender } = render(
			<ResultsAnnouncer query="all" message="20 jobs shown." />,
		);
		const status = screen.getByRole('status');

		rerender(<ResultsAnnouncer query="failed" message={null} />);
		expect(status).toBeEmptyDOMElement();

		rerender(<ResultsAnnouncer query="failed" message="3 jobs shown." />);
		expect(status).toHaveTextContent('3 jobs shown.');
		expect(screen.getByRole('status')).toBe(status);
	});

	it('WHEN two queries in a row give the same message THEN it is emptied in between, so it is read again', () => {
		const { rerender } = render(
			<ResultsAnnouncer query="all" message="20 jobs shown." />,
		);
		rerender(<ResultsAnnouncer query="a" message={null} />);
		rerender(<ResultsAnnouncer query="a" message="No jobs to show." />);
		const status = screen.getByRole('status');

		rerender(<ResultsAnnouncer query="b" message={null} />);
		expect(status).toBeEmptyDOMElement();
		rerender(<ResultsAnnouncer query="b" message="No jobs to show." />);

		expect(status).toHaveTextContent('No jobs to show.');
	});

	it('WHEN the results change without a new query THEN nothing new is read out', () => {
		const { rerender } = render(
			<ResultsAnnouncer query="all" message={null} />,
		);
		rerender(<ResultsAnnouncer query="failed" message="3 jobs shown." />);

		rerender(<ResultsAnnouncer query="failed" message="4 jobs shown." />);

		expect(screen.getByRole('status')).toHaveTextContent('3 jobs shown.');
	});
	it('WHEN a cached query gives the message just read out THEN the region changes, so it is read out again', () => {
		const { rerender } = render(
			<ResultsAnnouncer query="a" message="20 jobs shown." />,
		);
		rerender(<ResultsAnnouncer query="b" message={null} />);
		rerender(<ResultsAnnouncer query="b" message="20 jobs shown." />);
		const status = screen.getByRole('status');
		const changes = new MutationObserver(() => {});
		changes.observe(status, {
			childList: true,
			subtree: true,
			characterData: true,
		});

		rerender(<ResultsAnnouncer query="a" message="20 jobs shown." />);

		expect(changes.takeRecords()).not.toHaveLength(0);
		expect(status).toHaveTextContent('20 jobs shown.');
		changes.disconnect();
	});

	it('WHEN the query goes back before the new results load THEN the cached results are read out', () => {
		const { rerender } = render(<ResultsAnnouncer query="a" message={null} />);
		rerender(<ResultsAnnouncer query="b" message="20 jobs shown." />);
		rerender(<ResultsAnnouncer query="a" message={null} />);

		rerender(<ResultsAnnouncer query="b" message="20 jobs shown." />);

		expect(screen.getByRole('status')).toHaveTextContent('20 jobs shown.');
	});
});

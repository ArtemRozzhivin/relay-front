import { type JSX, useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { LoadMoreButton } from './load-more-button';

const PAGES = [3, 3, 2];

function PagedList(): JSX.Element {
	const [pages, setPages] = useState(1);
	const [isFetching, setIsFetching] = useState(false);
	const count = PAGES.slice(0, pages).reduce((sum, size) => sum + size, 0);

	return (
		<div>
			{Array.from({ length: count }, (_, index) => (
				<a key={index} href={`#row-${index + 1}`}>
					Row {index + 1}
				</a>
			))}
			<LoadMoreButton
				hasNextPage={pages < PAGES.length}
				isFetchingNextPage={isFetching}
				loadedCount={count}
				onLoadMore={() => {
					setIsFetching(true);
					setTimeout(() => {
						setPages((loaded) => loaded + 1);
						setIsFetching(false);
					});
				}}
			/>
		</div>
	);
}

describe('LoadMoreButton', () => {
	it('WHEN the list has no next page THEN no button renders, only an empty status region', () => {
		render(
			<LoadMoreButton
				hasNextPage={false}
				isFetchingNextPage={false}
				loadedCount={3}
				onLoadMore={vi.fn()}
			/>,
		);

		expect(screen.queryByRole('button')).toBeNull();
		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});

	it('WHEN clicked THEN onLoadMore runs once', async () => {
		const user = userEvent.setup();
		const onLoadMore = vi.fn();
		render(
			<LoadMoreButton
				hasNextPage
				isFetchingNextPage={false}
				loadedCount={3}
				onLoadMore={onLoadMore}
			/>,
		);

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		expect(onLoadMore).toHaveBeenCalledTimes(1);
	});

	it('WHEN the next page is loading THEN the button is busy, keeps focus and ignores clicks', async () => {
		const user = userEvent.setup();
		const onLoadMore = vi.fn();
		render(
			<LoadMoreButton
				hasNextPage
				isFetchingNextPage
				loadedCount={3}
				onLoadMore={onLoadMore}
			/>,
		);

		const button = screen.getByRole('button', { name: 'Load more' });
		expect(button).toHaveAttribute('aria-busy', 'true');
		expect(button).toHaveAttribute('aria-disabled', 'true');
		expect(button).toBeEnabled();

		await user.click(button);
		await user.keyboard('{Enter}');

		expect(button).toHaveFocus();
		expect(onLoadMore).not.toHaveBeenCalled();
	});

	it('WHEN a page loads THEN how many came is read out, and focus stays on the button', async () => {
		const user = userEvent.setup();
		render(<PagedList />);
		const button = screen.getByRole('button', { name: 'Load more' });

		await user.click(button);

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent('Loaded 3 more.'),
		);
		expect(button).toHaveFocus();
	});

	it('WHEN the last page loads THEN it is read out as the end, and focus moves to the last row instead of the page', async () => {
		const user = userEvent.setup();
		render(<PagedList />);
		await user.click(screen.getByRole('button', { name: 'Load more' }));
		await screen.findByRole('link', { name: 'Row 6' });

		await user.click(screen.getByRole('button', { name: 'Load more' }));

		await waitFor(() =>
			expect(screen.getByRole('status')).toHaveTextContent(
				'Loaded 2 more. Nothing more to load.',
			),
		);
		expect(screen.queryByRole('button')).toBeNull();
		await waitFor(() =>
			expect(screen.getByRole('link', { name: 'Row 8' })).toHaveFocus(),
		);
	});
});

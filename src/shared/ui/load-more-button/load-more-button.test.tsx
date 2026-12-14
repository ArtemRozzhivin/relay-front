import { type JSX, useState } from 'react';
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LoadMoreButton } from './load-more-button';

const PAGES = [3, 3, 2];

const RATE_LIMITED_ANSWER = '3f2b8c1e-9d4a-4e7b-8f60-2a1c5d9e7b34';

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
				hasMore={pages < PAGES.length}
				isLoadingMore={isFetching}
				isRefreshing={false}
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

afterEach(() => {
	vi.useRealTimers();
});

describe('LoadMoreButton', () => {
	it('WHEN the list has no next page THEN no button renders, only an empty status region', () => {
		render(
			<LoadMoreButton
				hasMore={false}
				isLoadingMore={false}
				isRefreshing={false}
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
				hasMore
				isLoadingMore={false}
				isRefreshing={false}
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
				hasMore
				isLoadingMore
				isRefreshing={false}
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
	it('WHEN a press brings nothing and the list later shrinks THEN nothing is read out', async () => {
		const user = userEvent.setup();
		const props = { hasMore: true, isRefreshing: false, onLoadMore: vi.fn() };
		const { rerender } = render(
			<LoadMoreButton {...props} isLoadingMore={false} loadedCount={20} />,
		);
		await user.click(screen.getByRole('button', { name: 'Load more' }));
		rerender(<LoadMoreButton {...props} isLoadingMore loadedCount={20} />);
		rerender(
			<LoadMoreButton {...props} isLoadingMore={false} loadedCount={20} />,
		);

		rerender(
			<LoadMoreButton {...props} isLoadingMore={false} loadedCount={17} />,
		);

		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});

	it('WHEN a press is dropped and the list later changes size THEN nothing is read out', async () => {
		const user = userEvent.setup();
		const props = {
			hasMore: true,
			isLoadingMore: false,
			isRefreshing: false,
			onLoadMore: vi.fn(),
		};
		const { rerender } = render(<LoadMoreButton {...props} loadedCount={20} />);
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		rerender(<LoadMoreButton {...props} loadedCount={17} />);
		rerender(<LoadMoreButton {...props} loadedCount={21} />);

		expect(screen.getByRole('status')).toBeEmptyDOMElement();
	});

	it('WHEN the list is refreshing THEN the button is busy but takes a press, keeps focus, and the press is sent once, after the refresh', async () => {
		const user = userEvent.setup();
		const onLoadMore = vi.fn();
		const props = {
			hasMore: true,
			isLoadingMore: false,
			onLoadMore,
			loadedCount: 20,
		};
		const { rerender } = render(<LoadMoreButton {...props} isRefreshing />);
		const button = screen.getByRole('button', { name: 'Load more' });
		expect(button).toHaveAttribute('aria-busy', 'true');
		expect(button).toHaveAttribute('aria-disabled', 'false');

		await user.click(button);
		expect(button).toHaveAttribute('aria-disabled', 'true');
		await user.keyboard('{Enter}');

		expect(button).toHaveFocus();
		expect(onLoadMore).not.toHaveBeenCalled();

		rerender(<LoadMoreButton {...props} isRefreshing={false} />);

		expect(onLoadMore).toHaveBeenCalledTimes(1);
		expect(button).toHaveAttribute('aria-busy', 'false');
	});

	it('WHEN the refresh ends on the last page THEN a press made during it sends nothing', async () => {
		const user = userEvent.setup();
		const onLoadMore = vi.fn();
		const props = { isLoadingMore: false, onLoadMore, loadedCount: 20 };
		const { rerender } = render(
			<LoadMoreButton {...props} hasMore isRefreshing />,
		);
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		rerender(
			<LoadMoreButton {...props} hasMore={false} isRefreshing={false} />,
		);

		expect(onLoadMore).not.toHaveBeenCalled();
	});
	it('WHEN a rate limit gives a wait THEN the button keeps focus but ignores presses until it ends, then "You can try again now." is read out and a press works', () => {
		vi.useFakeTimers();
		const onLoadMore = vi.fn();
		render(
			<LoadMoreButton
				hasMore
				isLoadingMore={false}
				isRefreshing={false}
				loadedCount={20}
				onLoadMore={onLoadMore}
				retryAfterSeconds={30}
				requestId={RATE_LIMITED_ANSWER}
			/>,
		);
		const button = screen.getByRole('button', { name: 'Load more' });
		expect(button).toHaveAttribute('aria-disabled', 'true');
		expect(button).toHaveAttribute('aria-busy', 'false');
		expect(button).toBeEnabled();

		fireEvent.click(button);
		act(() => vi.advanceTimersByTime(29_000));
		fireEvent.click(button);

		expect(onLoadMore).not.toHaveBeenCalled();
		expect(screen.getByRole('status')).toBeEmptyDOMElement();

		act(() => vi.advanceTimersByTime(1_000));

		expect(button).toHaveAttribute('aria-disabled', 'false');
		expect(screen.getByRole('status')).toHaveTextContent(
			'You can try again now.',
		);
		fireEvent.click(button);
		expect(onLoadMore).toHaveBeenCalledTimes(1);
	});

	it('WHEN a refresh with a press waiting for it ends in a rate limit THEN the press is dropped', async () => {
		const user = userEvent.setup();
		const onLoadMore = vi.fn();
		const props = {
			hasMore: true,
			isLoadingMore: false,
			onLoadMore,
			loadedCount: 20,
		};
		const { rerender } = render(<LoadMoreButton {...props} isRefreshing />);
		await user.click(screen.getByRole('button', { name: 'Load more' }));

		rerender(
			<LoadMoreButton
				{...props}
				isRefreshing={false}
				retryAfterSeconds={30}
				requestId={RATE_LIMITED_ANSWER}
			/>,
		);

		expect(onLoadMore).not.toHaveBeenCalled();
		expect(screen.getByRole('button', { name: 'Load more' })).toHaveAttribute(
			'aria-disabled',
			'true',
		);
	});
});

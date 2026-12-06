import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { LoadMoreButton } from './load-more-button';

describe('LoadMoreButton', () => {
	it('WHEN the list has no next page THEN nothing renders', () => {
		const { container } = render(
			<LoadMoreButton
				hasNextPage={false}
				isFetchingNextPage={false}
				onLoadMore={vi.fn()}
			/>,
		);

		expect(container).toBeEmptyDOMElement();
	});

	it('WHEN clicked THEN onLoadMore runs once', async () => {
		const user = userEvent.setup();
		const onLoadMore = vi.fn();
		render(
			<LoadMoreButton
				hasNextPage
				isFetchingNextPage={false}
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
			<LoadMoreButton hasNextPage isFetchingNextPage onLoadMore={onLoadMore} />,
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
});

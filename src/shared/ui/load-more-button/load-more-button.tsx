import type { JSX } from 'react';
import { LoaderCircle } from 'lucide-react';

import { cn } from '@/shared/lib';

import { Button } from '../button';

interface LoadMoreButtonProps {
	/** Whether the list has another page (`nextCursor` isn't null). */
	hasNextPage: boolean;
	/** Whether that page is loading now. */
	isFetchingNextPage: boolean;
	onLoadMore: () => void;
	label?: string;
	className?: string;
}

/**
 * "Load more" for a cursor list. Renders nothing once the list has no next
 * page.
 *
 * While the next page loads the button is busy: `aria-busy`, a spinner that
 * turns only under `prefers-reduced-motion: no-preference`, and clicks ignored.
 * It uses `aria-disabled`, not `disabled`, so keyboard focus stays on it.
 */
export function LoadMoreButton({
	hasNextPage,
	isFetchingNextPage,
	onLoadMore,
	label = 'Load more',
	className,
}: LoadMoreButtonProps): JSX.Element | null {
	if (!hasNextPage) return null;

	return (
		<Button
			type="button"
			variant="outline"
			aria-busy={isFetchingNextPage}
			aria-disabled={isFetchingNextPage}
			onClick={() => {
				if (!isFetchingNextPage) onLoadMore();
			}}
			className={cn(
				'aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
				className,
			)}
		>
			{isFetchingNextPage ? (
				<LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
			) : null}
			{label}
		</Button>
	);
}

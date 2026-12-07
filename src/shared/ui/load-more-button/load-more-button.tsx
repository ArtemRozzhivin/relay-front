import type { JSX } from 'react';
import { LoaderCircle } from 'lucide-react';

import { cn } from '@/shared/lib';

import { Button } from '../button';

interface LoadMoreButtonProps {
	hasNextPage: boolean;
	isFetchingNextPage: boolean;
	onLoadMore: () => void;
	label?: string;
	className?: string;
}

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
			// aria-disabled, not disabled, so keyboard focus stays on it.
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

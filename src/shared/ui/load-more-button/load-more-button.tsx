'use client';

import { type JSX, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

import { cn } from '@/shared/lib';
import { useFocusRescue } from '@/shared/lib/hooks';

import { Button } from '../button';

interface LoadMoreButtonProps {
	hasNextPage: boolean;
	isFetchingNextPage: boolean;
	onLoadMore: () => void;
	// How many items the list holds: what a press added is read out from it.
	loadedCount: number;
	label?: string;
	className?: string;
}

function loadedMessage(added: number, hasNextPage: boolean): string {
	const loaded = `Loaded ${added} more.`;
	return hasNextPage ? loaded : `${loaded} Nothing more to load.`;
}

export function LoadMoreButton({
	hasNextPage,
	isFetchingNextPage,
	onLoadMore,
	loadedCount,
	label = 'Load more',
	className,
}: LoadMoreButtonProps): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();
	const [countAtPress, setCountAtPress] = useState<number | null>(null);
	const [message, setMessage] = useState('');

	if (
		countAtPress !== null &&
		!isFetchingNextPage &&
		loadedCount !== countAtPress
	) {
		setCountAtPress(null);
		setMessage(loadedMessage(loadedCount - countAtPress, hasNextPage));
	}

	return (
		<>
			<span role="status" className="sr-only">
				{message}
			</span>
			{hasNextPage ? (
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					aria-busy={isFetchingNextPage}
					// aria-disabled, not disabled, so keyboard focus stays on it.
					aria-disabled={isFetchingNextPage}
					onClick={() => {
						if (isFetchingNextPage) return;
						// Emptied first, so "Loaded 20 more." twice in a row is read out twice.
						setMessage('');
						setCountAtPress(loadedCount);
						onLoadMore();
					}}
					className={cn(
						'aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
						className,
					)}
				>
					{isFetchingNextPage ? (
						<LoaderCircle
							aria-hidden="true"
							className="motion-safe:animate-spin"
						/>
					) : null}
					{label}
				</Button>
			) : null}
		</>
	);
}

'use client';

import { type JSX, useEffectEvent, useLayoutEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

import { RATE_LIMIT_OVER_MESSAGE } from '@/shared/config';
import { useFocusRescue, useRetryAfterWait } from '@/shared/lib/hooks';

import { Button } from '../button';

interface LoadMoreButtonProps {
	hasMore: boolean;
	isLoadingMore: boolean;
	// The loaded pages are being asked again; RTK drops a next-page request until that settles.
	isRefreshing: boolean;
	onLoadMore: () => void;
	// How many items the list holds: what a press added is read out from it.
	loadedCount: number;
	// A 429 holds Load more too: a press during the wait would only restart it.
	retryAfterSeconds?: number | null;
	requestId?: string | null;
	label?: string;
	size?: 'default' | 'sm';
	className?: string;
}

type Press = {
	countAtPress: number;
	// queued: waits for the refresh to settle; sent: for the page to start; loading: for it to come.
	phase: 'queued' | 'sent' | 'loading';
};

function loadedMessage(added: number, hasMore: boolean): string {
	if (added <= 0) return '';
	const loaded = `Loaded ${added} more.`;
	return hasMore ? loaded : `${loaded} Nothing more to load.`;
}

export function LoadMoreButton({
	hasMore,
	isLoadingMore,
	isRefreshing,
	onLoadMore,
	loadedCount,
	retryAfterSeconds,
	requestId,
	label = 'Load more',
	size = 'default',
	className,
}: LoadMoreButtonProps): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();
	const [press, setPress] = useState<Press | null>(null);
	const [replays, setReplays] = useState(0);
	const [message, setMessage] = useState('');
	const [wasWaiting, setWasWaiting] = useState(false);
	const replayPress = useEffectEvent(onLoadMore);
	const isWaiting = useRetryAfterWait(retryAfterSeconds, requestId) > 0;

	if (isWaiting !== wasWaiting) {
		setWasWaiting(isWaiting);
		if (!isWaiting) setMessage(RATE_LIMIT_OVER_MESSAGE);
	}

	if (press?.phase === 'queued' && !isRefreshing) {
		const canSend = hasMore && !isWaiting;
		setPress(canSend ? { ...press, phase: 'sent' } : null);
		if (canSend) setReplays((count) => count + 1);
	} else if (press?.phase === 'sent' && isLoadingMore) {
		setPress({ ...press, phase: 'loading' });
	} else if (press?.phase === 'loading' && !isLoadingMore) {
		// Ends with the request, so a press that brought nothing never claims a later change.
		setPress(null);
		setMessage(loadedMessage(loadedCount - press.countAtPress, hasMore));
	}

	// Before paint, so the button doesn't flash idle between the refresh and the replayed press.
	useLayoutEffect(() => {
		if (replays > 0) replayPress();
	}, [replays]);

	const isBusy = isLoadingMore || isRefreshing || press?.phase === 'queued';
	// A refresh alone still takes a press: it is queued and sent once the refresh settles.
	const ignoresPress = isLoadingMore || isWaiting || press?.phase === 'queued';

	return (
		<>
			<span role="status" className="sr-only">
				{message}
			</span>
			{hasMore ? (
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					size={size}
					aria-busy={isBusy}
					// aria-disabled, not disabled, so keyboard focus stays on it.
					aria-disabled={ignoresPress}
					onClick={() => {
						if (ignoresPress) return;
						// Emptied first, so "Loaded 20 more." twice in a row is read out twice.
						setMessage('');
						if (isRefreshing) {
							setPress({ countAtPress: loadedCount, phase: 'queued' });
							return;
						}
						setPress({ countAtPress: loadedCount, phase: 'sent' });
						onLoadMore();
					}}
					className={className}
				>
					{isBusy ? (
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

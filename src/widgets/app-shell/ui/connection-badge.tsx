'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { selectSocketStatus } from '@/shared/api';
import { cn } from '@/shared/lib';

import { CONNECTION_BADGE, type ConnectionIndicator } from '../config';

const DOT: Record<ConnectionIndicator, string> = {
	live: 'bg-signal',
	reconnecting: 'bg-muted-foreground motion-safe:animate-pulse',
	offline: 'bg-destructive',
};

export function ConnectionBadge(): JSX.Element {
	const view = CONNECTION_BADGE[useSelector(selectSocketStatus)];

	// The live region stays mounted while empty, so the first label to appear is announced.
	// aria-live spelled out: an open menu or dialog aria-hides everything except [aria-live].
	return (
		<div role="status" aria-live="polite">
			{view ? (
				<span
					className={cn(
						'inline-flex h-8 items-center gap-2 px-1 text-body-xs font-medium',
						view.indicator === 'offline'
							? 'text-destructive-text'
							: 'text-muted-foreground',
					)}
				>
					<span
						aria-hidden="true"
						className={cn('size-2 rounded-full', DOT[view.indicator])}
					/>
					<span className="sr-only">Connection: </span>
					{view.label}
				</span>
			) : null}
		</div>
	);
}

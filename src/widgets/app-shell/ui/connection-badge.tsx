'use client';

import type { JSX } from 'react';
import { useSelector } from 'react-redux';

import { selectSocketStatus } from '@/shared/api';
import { Badge } from '@/shared/ui';

import { CONNECTION_BADGE } from '../config';

export function ConnectionBadge(): JSX.Element {
	const view = CONNECTION_BADGE[useSelector(selectSocketStatus)];

	// The live region stays mounted while empty, so the first label to appear is announced.
	return (
		<div role="status">
			{view ? (
				<Badge tone={view.tone}>
					<span className="sr-only">Connection: </span>
					{view.label}
				</Badge>
			) : null}
		</div>
	);
}

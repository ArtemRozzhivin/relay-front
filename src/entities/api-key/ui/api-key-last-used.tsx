'use client';

import type { JSX } from 'react';

import { formatRelativeTime, RELATIVE_TIME_REFRESH_MS } from '@/shared/lib';
import { useNow } from '@/shared/lib/hooks';
import { Text } from '@/shared/ui';

import type { ApiKey } from '../model/api-key';

interface ApiKeyLastUsedProps {
	lastUsedAt: ApiKey['lastUsedAt'];
	className?: string;
}

export function ApiKeyLastUsed({
	lastUsedAt,
	className,
}: ApiKeyLastUsedProps): JSX.Element {
	// Read for the re-render alone: formatRelativeTime reads the clock itself.
	useNow(RELATIVE_TIME_REFRESH_MS);

	return (
		<Text as="span" className={className}>
			{lastUsedAt === null ? (
				'Never'
			) : (
				<time dateTime={lastUsedAt}>{formatRelativeTime(lastUsedAt)}</time>
			)}
		</Text>
	);
}

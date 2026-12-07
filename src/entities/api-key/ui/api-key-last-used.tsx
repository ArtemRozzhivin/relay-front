import type { JSX } from 'react';

import { formatRelativeTime } from '@/shared/lib';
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

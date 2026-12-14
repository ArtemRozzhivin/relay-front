import type { JSX } from 'react';

import { formatDate } from '@/shared/lib';
import { Text } from '@/shared/ui';

import type { ApiKey } from '../model/api-key';

interface ApiKeyCreatedProps {
	createdAt: ApiKey['createdAt'];
	className?: string;
}

export function ApiKeyCreated({
	createdAt,
	className,
}: ApiKeyCreatedProps): JSX.Element {
	return (
		<Text as="span" className={className}>
			<time dateTime={createdAt}>{formatDate(createdAt)}</time>
		</Text>
	);
}

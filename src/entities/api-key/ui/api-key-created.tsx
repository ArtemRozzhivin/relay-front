import type { ComponentProps, JSX } from 'react';

import { formatDate } from '@/shared/lib';
import { Text } from '@/shared/ui';

import type { ApiKey } from '../model/api-key';

interface ApiKeyCreatedProps {
	createdAt: ApiKey['createdAt'];
	variant?: ComponentProps<typeof Text>['variant'];
	className?: string;
}

export function ApiKeyCreated({
	createdAt,
	variant,
	className,
}: ApiKeyCreatedProps): JSX.Element {
	return (
		<Text as="span" variant={variant} className={className}>
			<time dateTime={createdAt}>{formatDate(createdAt)}</time>
		</Text>
	);
}

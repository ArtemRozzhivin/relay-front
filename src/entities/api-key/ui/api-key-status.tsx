import type { JSX } from 'react';

import { cn, formatDate } from '@/shared/lib';
import { Badge, Text } from '@/shared/ui';

import type { ApiKey } from '../model/api-key';

interface ApiKeyStatusProps {
	revokedAt: ApiKey['revokedAt'];
	className?: string;
}

export function ApiKeyStatus({
	revokedAt,
	className,
}: ApiKeyStatusProps): JSX.Element {
	if (revokedAt === null) {
		return (
			<Badge tone="done" className={className}>
				Active
			</Badge>
		);
	}

	return (
		<span className={cn('inline-flex items-center gap-2', className)}>
			<Badge tone="cancelled">Revoked</Badge>
			<Text as="span" size="xs" variant="secondary">
				<time dateTime={revokedAt}>{formatDate(revokedAt)}</time>
			</Text>
		</span>
	);
}

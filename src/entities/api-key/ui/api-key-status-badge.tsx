import type { JSX } from 'react';

import { cn, formatDate } from '@/shared/lib';
import { Badge, Text } from '@/shared/ui';

import { API_KEY_STATUS_LABELS } from '../config/api-key-statuses';
import type { ApiKey } from '../model/api-key';

interface ApiKeyStatusBadgeProps {
	revokedAt: ApiKey['revokedAt'];
	className?: string;
}

export function ApiKeyStatusBadge({
	revokedAt,
	className,
}: ApiKeyStatusBadgeProps): JSX.Element {
	if (revokedAt === null) {
		return (
			<Badge tone="done" className={className}>
				{API_KEY_STATUS_LABELS.active}
			</Badge>
		);
	}

	return (
		<span className={cn('inline-flex items-center gap-2', className)}>
			<Badge tone="cancelled">{API_KEY_STATUS_LABELS.revoked}</Badge>
			<Text as="span" size="xs" variant="secondary">
				<time dateTime={revokedAt}>{formatDate(revokedAt)}</time>
			</Text>
		</span>
	);
}

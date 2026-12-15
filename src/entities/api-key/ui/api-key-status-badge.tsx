import type { JSX } from 'react';

import { ROUTING_PATH } from '@/shared/config';
import { cn, formatDate } from '@/shared/lib';
import { Badge, Text, TextLink } from '@/shared/ui';

import {
	API_KEY_OFF_UPGRADE_LABEL,
	API_KEY_STATUS_LABELS,
} from '../config/api-key-statuses';
import type { ApiKey } from '../model/api-key';

interface ApiKeyStatusBadgeProps {
	revokedAt: ApiKey['revokedAt'];
	disabledAt: ApiKey['disabledAt'];
	offersUpgrade?: boolean;
	className?: string;
}

export function ApiKeyStatusBadge({
	revokedAt,
	disabledAt,
	offersUpgrade = false,
	className,
}: ApiKeyStatusBadgeProps): JSX.Element {
	if (revokedAt !== null) {
		return (
			<span className={cn('inline-flex items-center gap-2', className)}>
				<Badge tone="cancelled">{API_KEY_STATUS_LABELS.revoked}</Badge>
				<Text as="span" size="xs" variant="secondary">
					<time dateTime={revokedAt}>{formatDate(revokedAt)}</time>
				</Text>
			</span>
		);
	}

	if (disabledAt !== null) {
		return (
			<span className={cn('inline-flex items-center gap-2', className)}>
				<Badge tone="neutral">{API_KEY_STATUS_LABELS.off}</Badge>
				{offersUpgrade ? (
					<Text as="span" size="xs">
						<TextLink href={ROUTING_PATH.SETTINGS.BILLING}>
							{API_KEY_OFF_UPGRADE_LABEL}
						</TextLink>
					</Text>
				) : null}
			</span>
		);
	}

	return (
		<Badge tone="done" className={className}>
			{API_KEY_STATUS_LABELS.active}
		</Badge>
	);
}

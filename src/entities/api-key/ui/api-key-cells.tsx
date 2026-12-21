import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { TableCell } from '@/shared/ui';

import type { ApiKey } from '../model/api-key';
import { ApiKeyCreated } from './api-key-created';
import { ApiKeyLastUsed } from './api-key-last-used';
import { ApiKeyPrefix } from './api-key-prefix';
import { ApiKeyScopes } from './api-key-scopes';
import { ApiKeyStatusBadge } from './api-key-status-badge';

interface ApiKeyCellsProps {
	apiKey: ApiKey;
	emphasizeName?: boolean;
	offersUpgrade?: boolean;
}

export function ApiKeyCells({
	apiKey,
	emphasizeName = true,
	offersUpgrade = false,
}: ApiKeyCellsProps): JSX.Element {
	return (
		<>
			<TableCell
				className={cn(
					'max-w-64 min-w-40 whitespace-normal wrap-break-word',
					emphasizeName && 'font-medium',
				)}
			>
				{apiKey.name}
			</TableCell>
			<TableCell>
				<ApiKeyPrefix prefix={apiKey.prefix} />
			</TableCell>
			<TableCell>
				<ApiKeyScopes scopes={apiKey.scopes} className="flex-nowrap" />
			</TableCell>
			<TableCell>
				<ApiKeyCreated createdAt={apiKey.createdAt} />
			</TableCell>
			<TableCell>
				<ApiKeyLastUsed lastUsedAt={apiKey.lastUsedAt} />
			</TableCell>
			<TableCell>
				<ApiKeyStatusBadge
					revokedAt={apiKey.revokedAt}
					disabledAt={apiKey.disabledAt}
					offersUpgrade={offersUpgrade}
				/>
			</TableCell>
		</>
	);
}

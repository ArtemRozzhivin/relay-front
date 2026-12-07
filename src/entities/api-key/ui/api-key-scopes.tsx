import type { JSX } from 'react';

import { cn } from '@/shared/lib';
import { Badge } from '@/shared/ui';

import { API_KEY_SCOPE_LABELS } from '../config/api-key-scopes';
import { API_KEY_SCOPES, type ApiKeyScope } from '../model/api-key';

interface ApiKeyScopesProps {
	scopes: readonly ApiKeyScope[];
	className?: string;
}

export function ApiKeyScopes({
	scopes,
	className,
}: ApiKeyScopesProps): JSX.Element {
	const granted = API_KEY_SCOPES.filter((scope) => scopes.includes(scope));

	return (
		<ul aria-label="Scopes" className={cn('flex flex-wrap gap-1', className)}>
			{granted.map((scope) => (
				<li key={scope}>
					<Badge variant="secondary">{API_KEY_SCOPE_LABELS[scope]}</Badge>
				</li>
			))}
		</ul>
	);
}

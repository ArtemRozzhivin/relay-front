import type { JSX } from 'react';

import { CreateApiKey } from '@/features/create-api-key';

import { getPublicApiBaseUrl } from '@/shared/config';
import { PageShell, SectionCard } from '@/shared/ui';

import { ApiKeyUsage } from './api-key-usage';
import { ApiKeysList } from './api-keys-list';

const KEYS_HEADING_ID = 'api-keys-heading';

export function ApiKeysPage(): JSX.Element {
	return (
		<PageShell
			title="API keys"
			description="A key lets your own scripts call Relay without your password."
		>
			{/* The action stacks under the description on a narrow card, beside it in a fixed column on a wide one. */}
			<SectionCard
				headingId={KEYS_HEADING_ID}
				title="Your keys"
				description="Your plan sets how many keys can be active at once. To rotate a key, create the new one, move your scripts to it, then revoke the old one. At your plan's limit, revoke the old key first: scripts using it stop working from that moment until they get the new one."
				action={
					<CreateApiKey className="w-64 max-w-full @xl/keys-card:items-end @xl/keys-card:text-right" />
				}
				className="@container/keys-card"
				headerClassName="has-data-[slot=card-action]:grid-cols-1 @xl/keys-card:has-data-[slot=card-action]:grid-cols-[1fr_auto]"
				actionClassName="col-start-1 row-span-1 row-start-3 justify-self-stretch pt-2 @xl/keys-card:col-start-2 @xl/keys-card:row-span-2 @xl/keys-card:row-start-1 @xl/keys-card:justify-self-end @xl/keys-card:pt-0"
			>
				<ApiKeysList />
			</SectionCard>
			<ApiKeyUsage baseUrl={getPublicApiBaseUrl()} />
		</PageShell>
	);
}

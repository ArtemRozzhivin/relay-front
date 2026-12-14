import type { JSX } from 'react';

import { CreateApiKey } from '@/features/create-api-key';

import { getPublicApiBaseUrl } from '@/shared/config';
import { Container, H1, SectionCard, Text } from '@/shared/ui';

import { ApiKeyUsage } from './api-key-usage';
import { ApiKeysList } from './api-keys-list';

const KEYS_HEADING_ID = 'api-keys-heading';

export function ApiKeysPage(): JSX.Element {
	return (
		<main className="py-16">
			<Container className="flex flex-col gap-8">
				<div className="flex flex-col gap-2">
					<H1>API keys</H1>
					<Text variant="secondary">
						A key lets your own scripts call Relay without your password.
					</Text>
				</div>
				{/* The action stacks under the description on a narrow card, beside it in a fixed column on a wide one. */}
				<SectionCard
					headingId={KEYS_HEADING_ID}
					title="Your keys"
					description="You can hold one active key at a time. To rotate it, revoke the current key, then create a new one: scripts using the old key stop working from the moment you revoke it until they get the new one."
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
			</Container>
		</main>
	);
}

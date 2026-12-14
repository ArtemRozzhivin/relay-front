import type { JSX } from 'react';

import { CreateApiKey } from '@/features/create-api-key';

import { getPublicApiBaseUrl } from '@/shared/config';
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
	Container,
	H1,
	H2,
	Text,
} from '@/shared/ui';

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
				<section aria-labelledby={KEYS_HEADING_ID}>
					<Card className="@container/keys-card">
						{/* The action stacks under the description on a narrow card, beside it in a fixed column on a wide one. */}
						<CardHeader className="has-data-[slot=card-action]:grid-cols-1 @xl/keys-card:has-data-[slot=card-action]:grid-cols-[1fr_auto]">
							<CardTitle>
								<H2 id={KEYS_HEADING_ID}>Your keys</H2>
							</CardTitle>
							<CardDescription>
								You can hold one active key at a time. To rotate it, revoke the
								current key, then create a new one: scripts using the old key
								stop working from the moment you revoke it until they get the
								new one.
							</CardDescription>
							<CardAction className="col-start-1 row-span-1 row-start-3 justify-self-stretch pt-2 @xl/keys-card:col-start-2 @xl/keys-card:row-span-2 @xl/keys-card:row-start-1 @xl/keys-card:justify-self-end @xl/keys-card:pt-0">
								<CreateApiKey className="w-64 max-w-full @xl/keys-card:items-end @xl/keys-card:text-right" />
							</CardAction>
						</CardHeader>
						<CardContent>
							<ApiKeysList />
						</CardContent>
					</Card>
				</section>
				<ApiKeyUsage baseUrl={getPublicApiBaseUrl()} />
			</Container>
		</main>
	);
}

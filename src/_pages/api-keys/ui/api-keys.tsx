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
					<H1 className="text-3xl">API keys</H1>
					<Text variant="secondary">
						A key lets your own scripts call Relay without your password.
					</Text>
				</div>
				<section aria-labelledby={KEYS_HEADING_ID}>
					<Card>
						<CardHeader>
							<CardTitle>
								<H2 id={KEYS_HEADING_ID} className="text-xl">
									Your keys
								</H2>
							</CardTitle>
							<CardDescription>
								You can hold one active key at a time. To rotate it, revoke the
								current key, then create a new one: scripts using the old key
								stop working from the moment you revoke it until they get the
								new one.
							</CardDescription>
							<CardAction>
								<CreateApiKey className="max-w-64 text-right" />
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

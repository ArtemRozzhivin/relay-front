'use client';

import type { JSX } from 'react';
import { ExternalLink } from 'lucide-react';

import {
	API_KEY_SCOPE_DESCRIPTIONS,
	API_KEY_SCOPE_LABELS,
	API_KEY_SCOPES,
} from '@/entities/api-key';

import { API_ROUTES } from '@/shared/config';
import {
	Badge,
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
	CodeBlock,
	H2,
	H3,
	Text,
} from '@/shared/ui';

const USAGE_HEADING_ID = 'api-key-usage-heading';

const AUTHORIZATION_HEADER = 'Authorization: Bearer relay_…';

function curlExample(baseUrl: string): string {
	return [
		`curl "${baseUrl}${API_ROUTES.JOBS.LIST}?limit=1" \\`,
		'  -H "Authorization: Bearer $RELAY_API_KEY"',
	].join('\n');
}

interface ApiKeyUsageProps {
	baseUrl: string;
}

export function ApiKeyUsage({ baseUrl }: ApiKeyUsageProps): JSX.Element {
	const example = curlExample(baseUrl);

	return (
		<section aria-labelledby={USAGE_HEADING_ID}>
			<Card>
				<CardHeader>
					<CardTitle>
						<H2 id={USAGE_HEADING_ID}>Using your key</H2>
					</CardTitle>
					<CardDescription>
						Your scripts send the key with every request to Relay at{' '}
						<code className="font-mono text-foreground">{baseUrl}</code>, in
						this header:
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-col gap-6">
					<CodeBlock
						code={AUTHORIZATION_HEADER}
						overflow="scroll"
						label="Authorization header"
					/>
					<div className="flex flex-col gap-3">
						<H3>What a key may do</H3>
						<dl className="flex flex-col gap-2">
							{API_KEY_SCOPES.map((scope) => (
								<div
									key={scope}
									className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3"
								>
									<dt>
										<Badge variant="secondary">
											{API_KEY_SCOPE_LABELS[scope]}
										</Badge>
									</dt>
									<dd>
										<Text as="span">{API_KEY_SCOPE_DESCRIPTIONS[scope]}</Text>
									</dd>
								</div>
							))}
						</dl>
						<Text variant="secondary">
							Neither works for signing in, managing keys, admin pages or live
							updates: those need you signed in to this dashboard.
						</Text>
					</div>
					<div className="flex flex-col gap-3">
						<H3>Example</H3>
						<Text>
							List your newest job, with a key that can Read. Put your key in
							the <code className="font-mono">RELAY_API_KEY</code> environment
							variable first.
						</Text>
						<CodeBlock
							code={example}
							overflow="scroll"
							label="Example request"
							copyLabel="Copy example"
						/>
					</div>
					<Text>
						Every request a key can make is in the{' '}
						<a
							href={`${baseUrl}${API_ROUTES.DOCS}`}
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex items-center gap-1 font-medium text-primary-text underline underline-offset-4"
						>
							API reference
							<ExternalLink aria-hidden="true" className="size-3.5" />
							<span className="sr-only">(opens in a new tab)</span>
						</a>
						.
					</Text>
				</CardContent>
			</Card>
		</section>
	);
}

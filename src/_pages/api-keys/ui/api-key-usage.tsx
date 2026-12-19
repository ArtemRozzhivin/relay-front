'use client';

import { Fragment, type JSX } from 'react';
import { ExternalLink } from 'lucide-react';

import {
	API_KEY_SCOPE_DESCRIPTIONS,
	API_KEY_SCOPE_LABELS,
	API_KEY_SCOPES,
} from '@/entities/api-key';

import { API_ROUTES } from '@/shared/config';
import { Badge, CodeBlock, H3, Panel, PanelHeader, Text } from '@/shared/ui';

const USAGE_HEADING_ID = 'api-key-usage-heading';

const AUTHORIZATION_HEADER = 'Authorization: Bearer relay_…';

function curlExample(baseUrl: string): string {
	return [
		`curl "${baseUrl}${API_ROUTES.JOBS.LIST}?limit=1" \\`,
		'  -H "Authorization: Bearer $RELAY_API_KEY"',
	].join('\n');
}

function ReferenceLink({ baseUrl }: { baseUrl: string }): JSX.Element {
	return (
		<a
			href={`${baseUrl}${API_ROUTES.DOCS}`}
			target="_blank"
			rel="noopener noreferrer"
			className="inline-flex items-center gap-1 rounded-sm text-body-sm font-medium text-primary-text underline-offset-4 hover:underline"
		>
			API reference
			<ExternalLink aria-hidden="true" className="size-3.5" />
			<span className="sr-only">(opens in a new tab)</span>
		</a>
	);
}

interface ApiKeyUsageProps {
	baseUrl: string;
}

export function ApiKeyUsage({ baseUrl }: ApiKeyUsageProps): JSX.Element {
	const example = curlExample(baseUrl);

	return (
		<Panel as="section" aria-labelledby={USAGE_HEADING_ID}>
			<PanelHeader
				headingId={USAGE_HEADING_ID}
				title="Using your key"
				description={
					<>
						Scripts send the key with every request to Relay at{' '}
						<code className="font-mono text-foreground">{baseUrl}</code>.
					</>
				}
				action={<ReferenceLink baseUrl={baseUrl} />}
			/>
			<div className="grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
				<div className="flex min-w-0 flex-col gap-5 p-4">
					<div className="flex flex-col gap-2">
						<H3>Header</H3>
						<CodeBlock
							code={AUTHORIZATION_HEADER}
							overflow="scroll"
							label="Authorization header"
						/>
					</div>
					<div className="flex flex-col gap-2">
						<H3>What a key may do</H3>
						<dl className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2">
							{API_KEY_SCOPES.map((scope) => (
								<Fragment key={scope}>
									<dt>
										<Badge variant="secondary">
											{API_KEY_SCOPE_LABELS[scope]}
										</Badge>
									</dt>
									<dd>
										<Text>{API_KEY_SCOPE_DESCRIPTIONS[scope]}</Text>
									</dd>
								</Fragment>
							))}
						</dl>
						<Text size="xs" variant="secondary">
							Neither works for signing in, managing keys, admin pages or live
							updates: those need you signed in to this dashboard.
						</Text>
					</div>
				</div>
				<div className="flex min-w-0 flex-col gap-2 p-4">
					<H3>Example</H3>
					<Text variant="secondary">
						List your newest job with a key that can Read. Put the key in the{' '}
						<code className="font-mono text-foreground">RELAY_API_KEY</code>{' '}
						environment variable first.
					</Text>
					<CodeBlock
						code={example}
						overflow="scroll"
						label="Example request"
						copyLabel="Copy example"
					/>
				</div>
			</div>
		</Panel>
	);
}

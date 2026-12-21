import type { JSX } from 'react';
import { ShieldAlert } from 'lucide-react';

import { ApiKeyScopes, type CreatedApiKey } from '@/entities/api-key';

import { CodeBlock, Notice, Text } from '@/shared/ui';

interface ApiKeySecretProps {
	created: Pick<CreatedApiKey, 'name' | 'scopes' | 'key'>;
}

export function ApiKeySecret({ created }: ApiKeySecretProps): JSX.Element {
	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-col gap-2">
				<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
					<Text as="span" className="min-w-0 font-medium break-words">
						{created.name}
					</Text>
					<ApiKeyScopes scopes={created.scopes} />
				</div>
				<CodeBlock
					code={created.key}
					copyLabel="Copy key"
					showCopyLabel
					copyVariant="outline"
				/>
			</div>
			<Notice
				icon={
					<ShieldAlert
						aria-hidden="true"
						className="size-4 text-muted-foreground"
					/>
				}
			>
				Keep it somewhere safe, such as your server&apos;s secret settings. If
				you lose it, revoke this key and create a new one.
			</Notice>
		</div>
	);
}

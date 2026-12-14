import type { JSX } from 'react';

import { CodeBlock, Text } from '@/shared/ui';

interface ApiKeySecretProps {
	secret: string;
}

export function ApiKeySecret({ secret }: ApiKeySecretProps): JSX.Element {
	return (
		<div className="flex flex-col gap-3">
			<CodeBlock code={secret} copyLabel="Copy key" showCopyLabel />
			<Text size="sm" variant="secondary">
				Keep it somewhere safe, such as your server&apos;s secret settings. If
				you lose it, revoke this key and create a new one.
			</Text>
		</div>
	);
}

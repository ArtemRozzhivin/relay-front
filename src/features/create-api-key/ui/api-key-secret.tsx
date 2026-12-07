'use client';

import { type JSX, useRef } from 'react';

import { CopyButton, Text } from '@/shared/ui';

interface ApiKeySecretProps {
	secret: string;
}

export function ApiKeySecret({ secret }: ApiKeySecretProps): JSX.Element {
	const secretRef = useRef<HTMLElement>(null);

	return (
		<div className="flex flex-col gap-3">
			<div className="flex items-center gap-2 rounded-lg border border-border bg-muted p-3">
				<code
					ref={secretRef}
					className="min-w-0 flex-1 font-mono text-sm break-all text-foreground"
				>
					{secret}
				</code>
				<CopyButton
					value={secret}
					targetRef={secretRef}
					label="Copy key"
					showLabel
				/>
			</div>
			<Text size="sm" variant="secondary">
				Keep it somewhere safe, such as your server&apos;s secret settings. If
				you lose it, revoke this key and create a new one.
			</Text>
		</div>
	);
}

'use client';

import type { JSX } from 'react';

import {
	type ApiKey,
	formatKeyPrefix,
	isApiKeyActive,
} from '@/entities/api-key';

import { Button, Modal, Text } from '@/shared/ui';

import { useRevokeApiKeyConfirm } from '../model';

interface RevokeApiKeyProps {
	apiKey: Pick<ApiKey, 'id' | 'name' | 'prefix' | 'revokedAt'>;
	className?: string;
}

export function RevokeApiKey({
	apiKey,
	className,
}: RevokeApiKeyProps): JSX.Element | null {
	const { isOpen, open, close, confirm, isRevoking } = useRevokeApiKeyConfirm(
		apiKey.id,
	);

	if (!isApiKeyActive(apiKey)) return null;

	return (
		<>
			<Button
				type="button"
				variant="outline"
				color="destructive"
				size="sm"
				onClick={open}
				aria-label={`Revoke ${apiKey.name}`}
				className={className}
			>
				Revoke
			</Button>
			<Modal
				open={isOpen}
				onClose={close}
				title="Revoke this API key?"
				description={
					<>
						Anything using{' '}
						<Text as="span" size="md" className="font-medium">
							{apiKey.name}
						</Text>{' '}
						(
						<Text as="span" size="md" className="font-mono">
							{formatKeyPrefix(apiKey.prefix)}
						</Text>
						) stops working on its very next request. You can&apos;t undo this.
					</>
				}
				align="left"
				footer={
					<>
						<Button
							type="button"
							variant="outline"
							color="secondary"
							onClick={close}
						>
							Cancel
						</Button>
						<Button
							type="button"
							color="destructive"
							onClick={() => void confirm()}
							disabled={isRevoking}
						>
							{isRevoking ? 'Revoking…' : 'Revoke key'}
						</Button>
					</>
				}
			/>
		</>
	);
}

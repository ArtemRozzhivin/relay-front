'use client';

import type { JSX } from 'react';

import {
	type ApiKey,
	ApiKeyPrefix,
	apiKeyStatus,
	isApiKeyRevoked,
} from '@/entities/api-key';

import { Button, Modal, StatusAnnouncer, Text } from '@/shared/ui';

import { useRevokeApiKeyConfirm } from '../model';

const REVOKING_LABEL = 'Revoking…';

interface RevokeApiKeyProps {
	apiKey: Pick<ApiKey, 'id' | 'name' | 'prefix' | 'revokedAt' | 'disabledAt'>;
	className?: string;
}

export function RevokeApiKey({
	apiKey,
	className,
}: RevokeApiKeyProps): JSX.Element | null {
	const { isOpen, open, close, confirm, isRevoking } = useRevokeApiKeyConfirm(
		apiKey.id,
	);

	if (isApiKeyRevoked(apiKey)) return null;

	const isOff = apiKeyStatus(apiKey) === 'off';
	const keyName = (
		<>
			<Text as="span" size="md" className="font-medium">
				{apiKey.name}
			</Text>{' '}
			(<ApiKeyPrefix prefix={apiKey.prefix} className="text-body-md" />)
		</>
	);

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
					isOff ? (
						<>
							{keyName} is already off on your plan. Revoked, it stays off even
							if you upgrade. You can&apos;t undo this.
						</>
					) : (
						<>
							Anything using {keyName} stops working on its very next request.
							You can&apos;t undo this.
						</>
					)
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
							// aria-disabled, not disabled: focus stays on it while it reads Revoking….
							aria-disabled={isRevoking}
							aria-busy={isRevoking}
							onClick={() => void confirm()}
						>
							{isRevoking ? REVOKING_LABEL : 'Revoke key'}
						</Button>
						{/* Screen readers don't reliably re-read a focused button's new name, so a live region does. */}
						<StatusAnnouncer message={isRevoking ? REVOKING_LABEL : ''} />
					</>
				}
			/>
		</>
	);
}

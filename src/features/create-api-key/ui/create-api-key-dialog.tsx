'use client';

import { type JSX, useState } from 'react';

import type { CreatedApiKey } from '@/entities/api-key';

import type { RetryAfterCountdown } from '@/shared/lib/hooks';
import { Button, Modal } from '@/shared/ui';

import { ApiKeySecret } from './api-key-secret';
import { CreateApiKeyForm } from './create-api-key-form';

interface CreateApiKeyDialogProps {
	onClose: () => void;
	onCreated: (id: string) => void;
	rateLimit: RetryAfterCountdown;
}

export function CreateApiKeyDialog({
	onClose,
	onCreated,
	rateLimit,
}: CreateApiKeyDialogProps): JSX.Element {
	const [secret, setSecret] = useState<string | null>(null);

	const showSecret = (created: CreatedApiKey): void => {
		setSecret(created.key);
		onCreated(created.id);
	};

	if (secret === null) {
		return (
			<Modal
				open
				onClose={onClose}
				title="New API key"
				description="A key lets your own scripts call Relay. You can hold one active key at a time."
				align="left"
			>
				<CreateApiKeyForm
					onCreated={showSecret}
					onCancel={onClose}
					rateLimit={rateLimit}
				/>
			</Modal>
		);
	}

	return (
		<Modal
			open
			onClose={onClose}
			title="Your new API key"
			description="Copy it now. You won't see this key again."
			align="left"
			dismissOnOutsideClick={false}
			footer={
				<Button type="button" onClick={onClose}>
					Done
				</Button>
			}
		>
			<ApiKeySecret secret={secret} />
		</Modal>
	);
}

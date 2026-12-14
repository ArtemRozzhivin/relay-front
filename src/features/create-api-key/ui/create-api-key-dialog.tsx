'use client';

import { type JSX, useState } from 'react';

import type { RetryAfterCountdown } from '@/shared/lib/hooks';
import { Button, Modal } from '@/shared/ui';

import { useCreateApiKeyForm } from '../model';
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
	// Held here, not in the form: the dialog must know a create is under way to refuse closing.
	const form = useCreateApiKeyForm({
		onCreated: (created) => {
			setSecret(created.key);
			onCreated(created.id);
		},
		rateLimit,
	});

	if (secret === null) {
		// Closed mid-create, the dialog would be gone when the answer brings the secret.
		const closeUnlessCreating = (): void => {
			if (!form.isSubmitting) onClose();
		};

		return (
			<Modal
				open
				onClose={closeUnlessCreating}
				title="New API key"
				description="A key lets your own scripts call Relay. You can hold one active key at a time."
				align="left"
			>
				<CreateApiKeyForm form={form} onCancel={closeUnlessCreating} />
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

'use client';

import { type JSX, useEffect, useEffectEvent, useState } from 'react';
import { flushSync } from 'react-dom';
import { EyeOff } from 'lucide-react';

import type { CreatedApiKey } from '@/entities/api-key';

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
	const [created, setCreated] = useState<CreatedApiKey | null>(null);
	// Held here, not in the form: the dialog must know a create is under way to refuse closing.
	const form = useCreateApiKeyForm({
		onCreated: (answer) => {
			setCreated(answer);
			onCreated(answer.id);
		},
		rateLimit,
	});
	const close = useEffectEvent(onClose);

	useEffect(() => {
		if (created === null) return;
		// Synchronous, so the page enters the back/forward cache with the secret already unmounted.
		const closeBeforeHiding = (): void => flushSync(() => close());
		// A page some browser stored anyway comes back without it.
		const closeIfRestored = (event: PageTransitionEvent): void => {
			if (event.persisted) close();
		};
		window.addEventListener('pagehide', closeBeforeHiding);
		window.addEventListener('pageshow', closeIfRestored);
		return () => {
			window.removeEventListener('pagehide', closeBeforeHiding);
			window.removeEventListener('pageshow', closeIfRestored);
		};
	}, [created]);

	if (created === null) {
		// Closed mid-create, the dialog would be gone when the answer brings the secret.
		const closeUnlessCreating = (): void => {
			if (!form.isSubmitting) onClose();
		};

		return (
			<Modal
				open
				onClose={closeUnlessCreating}
				title="New API key"
				description="A key lets your own scripts call Relay. Your plan sets how many can be active at once."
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
			description={
				<span className="inline-flex items-start gap-1.5 font-medium text-foreground">
					<EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
					Copy it now. You won&apos;t see this key again.
				</span>
			}
			align="left"
			size="lg"
			dismissOnOutsideClick={false}
			footer={
				<Button type="button" onClick={onClose}>
					Done
				</Button>
			}
		>
			<ApiKeySecret created={created} />
		</Modal>
	);
}

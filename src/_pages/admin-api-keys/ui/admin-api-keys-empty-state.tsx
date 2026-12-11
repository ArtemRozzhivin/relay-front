'use client';

import type { JSX } from 'react';
import { KeyRound, MailWarning, SearchX } from 'lucide-react';

import { useFocusRescue } from '@/shared/lib/hooks';
import { Button, EmptyState } from '@/shared/ui';

import { ADMIN_API_KEYS_COPY } from '../config';

export function NoApiKeysYet(): JSX.Element {
	return (
		<EmptyState
			icon={KeyRound}
			title={ADMIN_API_KEYS_COPY.emptyTitle}
			description={ADMIN_API_KEYS_COPY.emptyDescription}
		/>
	);
}

export function NoMatchingApiKeys({
	onClearFilters,
}: {
	onClearFilters: () => void;
}): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<EmptyState
			icon={SearchX}
			title={ADMIN_API_KEYS_COPY.noMatchTitle}
			description={ADMIN_API_KEYS_COPY.noMatchDescription}
			action={
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					onClick={onClearFilters}
				>
					{ADMIN_API_KEYS_COPY.clearFilters}
				</Button>
			}
		/>
	);
}

export function EmailFilterNotValid({
	onClearFilters,
}: {
	onClearFilters: () => void;
}): JSX.Element {
	const rescueFocus = useFocusRescue<HTMLButtonElement>();

	return (
		<EmptyState
			icon={MailWarning}
			title={ADMIN_API_KEYS_COPY.invalidEmailTitle}
			description={ADMIN_API_KEYS_COPY.invalidEmailDescription}
			action={
				<Button
					ref={rescueFocus}
					type="button"
					variant="outline"
					onClick={onClearFilters}
				>
					{ADMIN_API_KEYS_COPY.clearFilters}
				</Button>
			}
		/>
	);
}

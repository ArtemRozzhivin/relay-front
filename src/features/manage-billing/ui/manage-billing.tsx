'use client';

import type { JSX } from 'react';

import { Button } from '@/shared/ui';

import { useManageBilling } from '../model';

export function ManageBilling(): JSX.Element {
	const { manage, isBusy } = useManageBilling();

	// aria-disabled, not disabled: focus stays on it while the link is on its way.
	return (
		<Button
			type="button"
			variant="outline"
			aria-disabled={isBusy}
			onClick={() => void manage()}
		>
			Manage billing
		</Button>
	);
}
